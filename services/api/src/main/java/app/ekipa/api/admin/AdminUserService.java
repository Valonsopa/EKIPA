package app.ekipa.api.admin;

import app.ekipa.api.error.ApiException;
import app.ekipa.api.error.ErrorCode;
import static app.ekipa.api.admin.AdminAuditLog.conflict;
import static app.ekipa.api.admin.AdminAuditLog.instant;
import static app.ekipa.api.admin.AdminAuditLog.notFound;

import app.ekipa.api.admin.AdminModels.AdminActionType;
import app.ekipa.api.admin.AdminModels.StaffRole;
import app.ekipa.api.admin.AdminModels.SubjectType;
import app.ekipa.api.admin.AdminModels.SuspendRequest;
import app.ekipa.api.admin.AdminModels.UserDetail;
import app.ekipa.api.admin.AdminModels.UserStatus;
import app.ekipa.api.admin.AdminModels.UserSummary;
import app.ekipa.api.moderation.SanctionService;
import app.ekipa.api.security.AdminAuthorizationService;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Users in the admin panel: list, filter, view, suspend and restore (T07). Moderators and super admins only.
 *
 * <p>Rules: staff never act on their own account; only a super admin acts on another staff account (PROPOSED);
 * deleted accounts cannot be suspended; a suspension has a reason and a duration and is enforced and appealable
 * like a suspension from the moderation queue; restoring lifts every active mute and suspension.
 */
@Service
public class AdminUserService {
    private final JdbcTemplate jdbcTemplate;
    private final Clock clock;
    private final AdminAuthorizationService authorization;
    private final SanctionService sanctions;
    private final AdminAuditLog audit;

    public AdminUserService(
            JdbcTemplate jdbcTemplate,
            Clock clock,
            AdminAuthorizationService authorization,
            SanctionService sanctions,
            AdminAuditLog audit) {
        this.jdbcTemplate = jdbcTemplate;
        this.clock = clock;
        this.authorization = authorization;
        this.sanctions = sanctions;
        this.audit = audit;
    }

    /**
     * Newest accounts first. {@code query} matches the username or display name (and, for super admins, the email
     * address), or is an exact user id.
     */
    @Transactional(readOnly = true)
    public List<UserSummary> list(
            UUID actorId, String query, UserStatus status, StaffRole role, Integer limit, Integer offset) {
        authorization.requireModerator(actorId);
        boolean superAdmin = authorization.isSuperAdmin(actorId);
        Timestamp now = Timestamp.from(clock.instant());
        StringBuilder where = new StringBuilder(" WHERE 1 = 1");
        List<Object> arguments = new ArrayList<>(List.of(now, now));
        String pattern = AdminAuditLog.contains(query);
        if (pattern != null) {
            UUID exactId = parseUuid(query.trim());
            where.append(" AND (LOWER(p.username) LIKE ? ESCAPE '\\' OR LOWER(p.display_name) LIKE ? ESCAPE '\\'");
            arguments.add(pattern);
            arguments.add(pattern);
            if (superAdmin) {
                where.append(" OR u.email_normalized LIKE ? ESCAPE '\\'");
                arguments.add(pattern);
            }
            if (exactId != null) {
                where.append(" OR u.id = ?");
                arguments.add(exactId);
            }
            where.append(")");
        }
        if (status != null) {
            String suspended = "EXISTS (SELECT 1 FROM user_sanctions s WHERE s.user_id = u.id"
                    + " AND s.sanction_type = 'SUSPEND' AND s.lifted_at IS NULL AND s.ends_at > ?)";
            String muted = "EXISTS (SELECT 1 FROM user_sanctions s WHERE s.user_id = u.id"
                    + " AND s.sanction_type = 'MUTE' AND s.lifted_at IS NULL AND s.ends_at > ?)";
            switch (status) {
                case DELETED -> where.append(" AND u.deleted_at IS NOT NULL");
                case SUSPENDED -> {
                    where.append(" AND u.deleted_at IS NULL AND ").append(suspended);
                    arguments.add(now);
                }
                case MUTED -> {
                    where.append(" AND u.deleted_at IS NULL AND NOT ").append(suspended).append(" AND ").append(muted);
                    arguments.add(now);
                    arguments.add(now);
                }
                case ACTIVE -> {
                    where.append(" AND u.deleted_at IS NULL AND NOT ").append(suspended)
                            .append(" AND NOT ").append(muted);
                    arguments.add(now);
                    arguments.add(now);
                }
                default -> throw new IllegalStateException("Unknown status " + status);
            }
        }
        if (role != null) {
            where.append(" AND EXISTS (SELECT 1 FROM user_roles r WHERE r.user_id = u.id AND r.role_code = ?)");
            arguments.add(role.name());
        }
        arguments.add(AdminAuditLog.limit(limit));
        arguments.add(AdminAuditLog.offset(offset));
        List<Row> rows = jdbcTemplate.query(USER_SELECT + where + " ORDER BY u.created_at DESC, u.id LIMIT ? OFFSET ?",
                (rs, row) -> mapRow(rs), arguments.toArray());
        Map<UUID, List<StaffRole>> roles = roles(rows.stream().map(Row::id).toList());
        return rows.stream().map(row -> row.summary(roles.getOrDefault(row.id(), List.of()), superAdmin)).toList();
    }

    @Transactional(readOnly = true)
    public UserDetail get(UUID actorId, UUID userId) {
        authorization.requireModerator(actorId);
        return detail(userId, authorization.isSuperAdmin(actorId));
    }

    @Transactional
    public UserDetail suspend(UUID actorId, UUID userId, SuspendRequest request) {
        authorization.requireModerator(actorId);
        String reason = AdminAuditLog.reason(request.reason());
        lockActionableUser(actorId, userId, true);
        if (sanctions.current(userId).suspended()) {
            throw conflict("The account is already suspended");
        }
        Instant now = clock.instant();
        audit.recordSuspension(actorId, userId, reason, now, now.plus(Duration.ofHours(request.durationHours())));
        return detail(userId, authorization.isSuperAdmin(actorId));
    }

    /** Lifts every active mute and suspension of the account. */
    @Transactional
    public UserDetail restore(UUID actorId, UUID userId, String rawReason) {
        authorization.requireModerator(actorId);
        String reason = AdminAuditLog.reason(rawReason);
        lockActionableUser(actorId, userId, false);
        Instant now = clock.instant();
        int lifted = jdbcTemplate.update("""
                UPDATE user_sanctions SET lifted_at = ?
                WHERE user_id = ? AND lifted_at IS NULL AND ends_at > ?
                """, Timestamp.from(now), userId, Timestamp.from(now));
        if (lifted == 0) {
            throw conflict("The account has no active mute or suspension");
        }
        audit.record(actorId, AdminActionType.USER_RESTORED, SubjectType.USER, userId, userId, reason, now);
        return detail(userId, authorization.isSuperAdmin(actorId));
    }

    /** Locks the account row (so two staff members cannot act on it at once) and checks who may act on it. */
    private void lockActionableUser(UUID actorId, UUID userId, boolean refuseDeleted) {
        List<Timestamp> found = jdbcTemplate.query(
                "SELECT deleted_at FROM users WHERE id = ? FOR UPDATE",
                (rs, row) -> rs.getTimestamp("deleted_at"), userId);
        if (found.isEmpty()) {
            throw notFound("User");
        }
        if (actorId.equals(userId)) {
            throw new ApiException(HttpStatus.FORBIDDEN, ErrorCode.FORBIDDEN, "Staff cannot act on their own account");
        }
        if (authorization.isStaff(userId) && !authorization.isSuperAdmin(actorId)) {
            throw new ApiException(HttpStatus.FORBIDDEN, ErrorCode.FORBIDDEN, "Only a super admin can act on a staff account");
        }
        if (refuseDeleted && found.get(0) != null) {
            throw conflict("The account is deleted");
        }
    }

    private UserDetail detail(UUID userId, boolean superAdmin) {
        Timestamp now = Timestamp.from(clock.instant());
        record Extra(String city, String locale, Instant deletionScheduledFor, int matches, int teams, int filed) {}
        List<Row> rows = jdbcTemplate.query(USER_SELECT + " WHERE u.id = ?", (rs, row) -> mapRow(rs), now, now, userId);
        if (rows.isEmpty()) {
            throw notFound("User");
        }
        Extra extra = jdbcTemplate.queryForObject("""
                SELECT p.city, p.locale,
                       (SELECT d.scheduled_for FROM account_deletion_requests d
                        WHERE d.user_id = u.id AND d.status = 'PENDING') AS deletion_scheduled_for,
                       (SELECT COUNT(*) FROM matches m WHERE m.owner_id = u.id) AS matches_organised,
                       (SELECT COUNT(*) FROM official_teams t WHERE t.owner_user_id = u.id) AS teams_owned,
                       (SELECT COUNT(*) FROM moderation_reports r WHERE r.reporter_user_id = u.id) AS reports_filed
                FROM users u LEFT JOIN player_profiles p ON p.user_id = u.id
                WHERE u.id = ?
                """, (rs, row) -> new Extra(
                rs.getString("city"),
                rs.getString("locale"),
                instant(rs, "deletion_scheduled_for"),
                rs.getInt("matches_organised"),
                rs.getInt("teams_owned"),
                rs.getInt("reports_filed")), userId);
        List<String> activities = jdbcTemplate.queryForList(
                "SELECT activity_slug FROM player_activities WHERE user_id = ? ORDER BY activity_slug",
                String.class, userId);
        UserSummary summary = rows.get(0).summary(roles(List.of(userId)).getOrDefault(userId, List.of()), superAdmin);
        return new UserDetail(summary, extra.city(), extra.locale(), activities, extra.deletionScheduledFor(),
                extra.matches(), extra.teams(), extra.filed(), audit.forUser(userId));
    }

    private static final String USER_SELECT = """
            SELECT u.id, u.email, u.email_verified, u.created_at, u.deleted_at, p.username, p.display_name,
                   (SELECT MAX(s.ends_at) FROM user_sanctions s WHERE s.user_id = u.id
                        AND s.sanction_type = 'SUSPEND' AND s.lifted_at IS NULL AND s.ends_at > ?) AS suspended_until,
                   (SELECT MAX(s.ends_at) FROM user_sanctions s WHERE s.user_id = u.id
                        AND s.sanction_type = 'MUTE' AND s.lifted_at IS NULL AND s.ends_at > ?) AS muted_until,
                   (SELECT COUNT(*) FROM moderation_reports r WHERE r.target_user_id = u.id
                        AND r.status IN ('OPEN', 'UNDER_REVIEW')) AS open_reports
            FROM users u
            LEFT JOIN player_profiles p ON p.user_id = u.id
            """;

    private record Row(
            UUID id,
            String username,
            String displayName,
            String email,
            boolean emailVerified,
            Instant suspendedUntil,
            Instant mutedUntil,
            int openReports,
            Instant createdAt,
            Instant deletedAt) {
        UserSummary summary(List<StaffRole> roles, boolean showEmail) {
            UserStatus status = deletedAt != null ? UserStatus.DELETED
                    : suspendedUntil != null ? UserStatus.SUSPENDED
                    : mutedUntil != null ? UserStatus.MUTED
                    : UserStatus.ACTIVE;
            return new UserSummary(id, username, displayName, showEmail ? email : null, emailVerified, roles,
                    status, mutedUntil, suspendedUntil, openReports, createdAt, deletedAt);
        }
    }

    private static Row mapRow(ResultSet rs) throws SQLException {
        return new Row(
                rs.getObject("id", UUID.class),
                rs.getString("username"),
                rs.getString("display_name"),
                rs.getString("email"),
                rs.getBoolean("email_verified"),
                instant(rs, "suspended_until"),
                instant(rs, "muted_until"),
                rs.getInt("open_reports"),
                instant(rs, "created_at"),
                instant(rs, "deleted_at"));
    }

    private Map<UUID, List<StaffRole>> roles(List<UUID> userIds) {
        if (userIds.isEmpty()) {
            return Collections.emptyMap();
        }
        String placeholders = String.join(", ", Collections.nCopies(userIds.size(), "?"));
        Map<UUID, List<StaffRole>> roles = new HashMap<>();
        jdbcTemplate.query("SELECT user_id, role_code FROM user_roles WHERE user_id IN (" + placeholders
                + ") ORDER BY role_code", resultSet -> {
            roles.computeIfAbsent(resultSet.getObject("user_id", UUID.class), key -> new ArrayList<>())
                    .add(StaffRole.valueOf(resultSet.getString("role_code")));
        }, userIds.toArray());
        return roles;
    }

    private static UUID parseUuid(String value) {
        try {
            return value.length() == 36 ? UUID.fromString(value) : null;
        } catch (IllegalArgumentException exception) {
            return null;
        }
    }
}
