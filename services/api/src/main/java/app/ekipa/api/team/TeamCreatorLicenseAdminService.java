package app.ekipa.api.team;

import app.ekipa.api.error.ApiException;
import app.ekipa.api.error.ErrorCode;
import app.ekipa.api.security.AdminAuthorizationService;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class TeamCreatorLicenseAdminService {
    private final JdbcTemplate jdbcTemplate;
    private final Clock clock;
    private final AdminAuthorizationService adminAuthorizationService;

    public TeamCreatorLicenseAdminService(
            JdbcTemplate jdbcTemplate,
            Clock clock,
            AdminAuthorizationService adminAuthorizationService) {
        this.jdbcTemplate = jdbcTemplate;
        this.clock = clock;
        this.adminAuthorizationService = adminAuthorizationService;
    }

    @Transactional(readOnly = true)
    public List<TeamCreatorLicenseResponse> list(UUID actorId, UUID targetUserId) {
        adminAuthorizationService.requireSuperAdmin(actorId);
        return jdbcTemplate.query("""
                SELECT l.id, l.user_id, p.username, l.activity_slug, l.granted_by,
                       l.granted_at, l.expires_at, l.revoked_at
                FROM team_creator_licenses l
                JOIN player_profiles p ON p.user_id = l.user_id
                WHERE CAST(? AS UUID) IS NULL OR l.user_id = CAST(? AS UUID)
                ORDER BY l.granted_at DESC, l.id
                LIMIT 100
                """, this::mapLicense, targetUserId, targetUserId);
    }

    @Transactional
    public TeamCreatorLicenseResponse grant(UUID actorId, TeamCreatorLicenseGrantRequest request) {
        adminAuthorizationService.requireSuperAdmin(actorId);
        String activity = request.activitySlug().trim().toLowerCase(Locale.ROOT);
        String reason = normalizeReason(request.reason());
        Instant now = clock.instant();
        if (request.expiresAt() != null && !request.expiresAt().isAfter(now)) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, ErrorCode.UNPROCESSABLE, "License expiry must be in the future");
        }
        lockTargetUser(request.userId());
        Integer activityCount = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM activities WHERE slug = ?", Integer.class, activity);
        if (activityCount == null || activityCount == 0) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, ErrorCode.UNPROCESSABLE, "Unknown activity");
        }

        List<LicenseState> existing = jdbcTemplate.query("""
                SELECT id, expires_at, revoked_at
                FROM team_creator_licenses
                WHERE user_id = ? AND activity_slug = ?
                FOR UPDATE
                """, (rs, row) -> new LicenseState(
                rs.getObject("id", UUID.class),
                instantOrNull(rs, "expires_at"),
                instantOrNull(rs, "revoked_at")), request.userId(), activity);
        UUID licenseId;
        if (!existing.isEmpty()) {
            LicenseState license = existing.get(0);
            if (license.revokedAt() == null
                    && (license.expiresAt() == null || license.expiresAt().isAfter(now))) {
                throw new ApiException(HttpStatus.CONFLICT, ErrorCode.CONFLICT, "An active license already exists");
            }
            licenseId = license.id();
            jdbcTemplate.update("""
                    UPDATE team_creator_licenses
                    SET granted_by = ?, granted_at = ?, grant_reason = ?, expires_at = ?,
                        revoked_at = NULL, revoked_by = NULL
                    WHERE id = ?
                    """, actorId, timestamp(now), reason, timestampOrNull(request.expiresAt()), licenseId);
        } else {
            licenseId = UUID.randomUUID();
            jdbcTemplate.update("""
                    INSERT INTO team_creator_licenses
                        (id, user_id, activity_slug, granted_at, expires_at,
                         granted_by, grant_reason, revoked_at, revoked_by)
                    VALUES (?, ?, ?, ?, ?, ?, ?, NULL, NULL)
                    """, licenseId, request.userId(), activity, timestamp(now),
                    timestampOrNull(request.expiresAt()), actorId, reason);
        }
        insertEvent(licenseId, actorId, request.userId(), activity, "GRANTED",
                request.expiresAt(), reason, now);
        return findLicense(licenseId);
    }

    @Transactional
    public TeamCreatorLicenseResponse revoke(
            UUID actorId, UUID licenseId, TeamCreatorLicenseRevokeRequest request) {
        adminAuthorizationService.requireSuperAdmin(actorId);
        List<UUID> targetUserIds = jdbcTemplate.queryForList(
                "SELECT user_id FROM team_creator_licenses WHERE id = ?", UUID.class, licenseId);
        UUID targetUserId = targetUserIds.stream().findFirst().orElseThrow(TeamCreatorLicenseAdminService::notFound);
        lockTargetUser(targetUserId);
        List<LicenseState> licenses = jdbcTemplate.query("""
                SELECT id, expires_at, revoked_at
                FROM team_creator_licenses WHERE id = ? FOR UPDATE
                """, (rs, row) -> new LicenseState(
                rs.getObject("id", UUID.class),
                instantOrNull(rs, "expires_at"),
                instantOrNull(rs, "revoked_at")), licenseId);
        LicenseState license = licenses.stream().findFirst().orElseThrow(TeamCreatorLicenseAdminService::notFound);
        Instant now = clock.instant();
        if (license.revokedAt() != null || (license.expiresAt() != null && !license.expiresAt().isAfter(now))) {
            throw new ApiException(HttpStatus.CONFLICT, ErrorCode.CONFLICT, "License is not active");
        }
        String reason = normalizeReason(request.reason());
        jdbcTemplate.update(
                "UPDATE team_creator_licenses SET revoked_at = ?, revoked_by = ? WHERE id = ?",
                timestamp(now), actorId, licenseId);
        String activity = jdbcTemplate.queryForObject(
                "SELECT activity_slug FROM team_creator_licenses WHERE id = ?", String.class, licenseId);
        insertEvent(licenseId, actorId, targetUserId, activity, "REVOKED", license.expiresAt(), reason, now);
        return findLicense(licenseId);
    }

    @Transactional(readOnly = true)
    public List<TeamCreatorLicenseEventResponse> events(UUID actorId, UUID licenseId) {
        adminAuthorizationService.requireSuperAdmin(actorId);
        Integer licenseCount = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM team_creator_licenses WHERE id = ?", Integer.class, licenseId);
        if (licenseCount == null || licenseCount == 0) {
            throw notFound();
        }
        return jdbcTemplate.query("""
                SELECT id, license_id, actor_user_id, target_user_id, activity_slug,
                       action, license_expires_at, reason, occurred_at
                FROM team_creator_license_events
                WHERE license_id = ?
                ORDER BY occurred_at DESC, event_seq DESC
                LIMIT 100
                """, this::mapEvent, licenseId);
    }

    private void lockTargetUser(UUID userId) {
        List<UUID> users = jdbcTemplate.queryForList(
                "SELECT id FROM users WHERE id = ? FOR UPDATE", UUID.class, userId);
        if (users.isEmpty()) {
            throw notFound();
        }
    }

    private TeamCreatorLicenseResponse findLicense(UUID licenseId) {
        List<TeamCreatorLicenseResponse> licenses = jdbcTemplate.query("""
                SELECT l.id, l.user_id, p.username, l.activity_slug, l.granted_by,
                       l.granted_at, l.expires_at, l.revoked_at
                FROM team_creator_licenses l
                JOIN player_profiles p ON p.user_id = l.user_id
                WHERE l.id = ?
                """, this::mapLicense, licenseId);
        return licenses.stream().findFirst().orElseThrow(TeamCreatorLicenseAdminService::notFound);
    }

    private void insertEvent(
            UUID licenseId,
            UUID actorId,
            UUID targetUserId,
            String activity,
            String action,
            Instant expiresAt,
            String reason,
            Instant now) {
        jdbcTemplate.update("""
                INSERT INTO team_creator_license_events
                    (id, license_id, actor_user_id, target_user_id, activity_slug,
                     action, license_expires_at, reason, occurred_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """, UUID.randomUUID(), licenseId, actorId, targetUserId, activity, action,
                timestampOrNull(expiresAt), reason, timestamp(now));
    }

    private TeamCreatorLicenseResponse mapLicense(ResultSet rs, int row) throws SQLException {
        return new TeamCreatorLicenseResponse(
                rs.getObject("id", UUID.class),
                rs.getObject("user_id", UUID.class),
                rs.getString("username"),
                rs.getString("activity_slug"),
                rs.getObject("granted_by", UUID.class),
                rs.getTimestamp("granted_at").toInstant(),
                instantOrNull(rs, "expires_at"),
                instantOrNull(rs, "revoked_at"));
    }

    private TeamCreatorLicenseEventResponse mapEvent(ResultSet rs, int row) throws SQLException {
        return new TeamCreatorLicenseEventResponse(
                rs.getObject("id", UUID.class),
                rs.getObject("license_id", UUID.class),
                rs.getObject("actor_user_id", UUID.class),
                rs.getObject("target_user_id", UUID.class),
                rs.getString("activity_slug"),
                rs.getString("action"),
                instantOrNull(rs, "license_expires_at"),
                rs.getString("reason"),
                rs.getTimestamp("occurred_at").toInstant());
    }

    private static Instant instantOrNull(ResultSet rs, String column) throws SQLException {
        Timestamp value = rs.getTimestamp(column);
        return value == null ? null : value.toInstant();
    }

    private static Timestamp timestamp(Instant value) {
        return Timestamp.from(value);
    }

    private static Timestamp timestampOrNull(Instant value) {
        return value == null ? null : timestamp(value);
    }

    private static String normalizeReason(String reason) {
        String normalized = reason.trim();
        if (normalized.length() < 5) {
            throw new ApiException(HttpStatus.BAD_REQUEST, ErrorCode.BAD_REQUEST, "Reason must contain at least 5 characters");
        }
        return normalized;
    }

    private static ApiException notFound() {
        return new ApiException(HttpStatus.NOT_FOUND, ErrorCode.NOT_FOUND, "License or user not found");
    }

    private record LicenseState(UUID id, Instant expiresAt, Instant revokedAt) {}
}
