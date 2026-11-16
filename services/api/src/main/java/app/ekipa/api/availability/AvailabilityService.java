package app.ekipa.api.availability;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class AvailabilityService {
    private static final Duration MIN_DURATION = Duration.ofMinutes(15);
    private static final Duration MAX_DURATION = Duration.ofDays(7);
    private static final String RESPONSE_COLUMNS = """
            a.id, a.user_id, p.username, p.display_name, a.activity_slug, a.mode,
            a.message, a.visibility, a.status, a.expires_at, a.created_at,
            a.available_from, a.available_until, a.platform
            """;

    private final JdbcTemplate jdbcTemplate;
    private final Clock clock;
    private final AvailabilityInvitationService invitationService;

    public AvailabilityService(
            JdbcTemplate jdbcTemplate, Clock clock, AvailabilityInvitationService invitationService) {
        this.jdbcTemplate = jdbcTemplate;
        this.clock = clock;
        this.invitationService = invitationService;
    }

    private static void validateAvailabilityWindow(
            Instant availableFrom, Instant availableUntil, Instant expiresAt, Instant now) {
        if ((availableFrom == null) != (availableUntil == null)) {
            throw new ResponseStatusException(
                    HttpStatus.UNPROCESSABLE_ENTITY, "Availability start and end must be provided together");
        }
        if (availableFrom != null
                && (!availableUntil.isAfter(now)
                    || !availableUntil.isAfter(availableFrom)
                    || availableUntil.isAfter(expiresAt))) {
            throw new ResponseStatusException(
                    HttpStatus.UNPROCESSABLE_ENTITY, "Availability window must not have ended and must end before expiry");
        }
    }

    private static java.sql.Timestamp timestamp(Instant value) {
        return value == null ? null : java.sql.Timestamp.from(value);
    }

    private static Instant instant(java.sql.ResultSet resultSet, String column) throws java.sql.SQLException {
        java.sql.Timestamp value = resultSet.getTimestamp(column);
        return value == null ? null : value.toInstant();
    }

    private static String normalizePlatform(String platform) {
        if (platform == null) {
            return null;
        }
        String normalized = platform.trim();
        return normalized.isEmpty() ? null : normalized;
    }

    @Transactional
    public AvailabilityResponse create(UUID userId, AvailabilityCreateRequest request) {
        Instant now = clock.instant();
        validateExpiry(request.expiresAt(), now);
        validateAvailabilityWindow(request.availableFrom(), request.availableUntil(), request.expiresAt(), now);
        String activitySlug = request.activitySlug().trim().toLowerCase(Locale.ROOT);
        Integer selected = jdbcTemplate.queryForObject("""
                SELECT COUNT(*) FROM player_activities
                WHERE user_id = ? AND activity_slug = ?
                """, Integer.class, userId, activitySlug);
        if (selected == null || selected == 0) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, "Activity is not selected on profile");
        }

        UUID id = UUID.randomUUID();
        jdbcTemplate.update("""
                INSERT INTO availability_posts
                    (id, user_id, activity_slug, mode, message, visibility, status, expires_at,
                     available_from, available_until, platform, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, 'OPEN', ?, ?, ?, ?, ?, ?)
                """,
                id,
                userId,
                activitySlug,
                request.mode().name(),
                normalizeMessage(request.message()),
                request.visibility().name(),
                java.sql.Timestamp.from(request.expiresAt()),
                timestamp(request.availableFrom()),
                timestamp(request.availableUntil()),
                normalizePlatform(request.platform()),
                java.sql.Timestamp.from(now),
                java.sql.Timestamp.from(now));
        return findOwned(id, userId);
    }

    @Transactional
    public List<AvailabilityResponse> list(UUID userId, String activitySlug) {
        Instant now = clock.instant();
        jdbcTemplate.update("""
                UPDATE availability_posts SET status = 'EXPIRED', updated_at = ?
                WHERE status = 'OPEN' AND expires_at <= ?
                """, java.sql.Timestamp.from(now), java.sql.Timestamp.from(now));
        jdbcTemplate.update("""
                UPDATE availability_invitations SET status = 'CANCELLED', updated_at = ?
                WHERE status = 'PENDING' AND availability_id IN (
                    SELECT id FROM availability_posts WHERE status = 'EXPIRED'
                )
                """, java.sql.Timestamp.from(now));
        String normalizedActivity = activitySlug == null || activitySlug.isBlank()
                ? null : activitySlug.trim().toLowerCase(Locale.ROOT);
        return jdbcTemplate.query("""
                SELECT %s
                FROM availability_posts a
                JOIN player_profiles p ON p.user_id = a.user_id
                WHERE (a.user_id = ? OR (
                    a.status = 'OPEN' AND a.expires_at > ?
                    AND (a.visibility = 'PUBLIC' OR (
                        a.visibility = 'FRIENDS' AND EXISTS (
                            SELECT 1 FROM friendships f
                            WHERE (f.low_user_id = ? AND f.high_user_id = a.user_id)
                                OR (f.high_user_id = ? AND f.low_user_id = a.user_id)
                        )
                    ))
                ))
                AND (a.user_id = ? OR NOT EXISTS (
                    SELECT 1 FROM user_blocks b
                    WHERE (b.blocker_user_id = ? AND b.blocked_user_id = a.user_id)
                        OR (b.blocker_user_id = a.user_id AND b.blocked_user_id = ?)
                ))
                AND (CAST(? AS VARCHAR) IS NULL OR a.activity_slug = CAST(? AS VARCHAR))
                ORDER BY CASE WHEN a.user_id = ? THEN 0 ELSE 1 END, a.expires_at, a.created_at DESC
                LIMIT 50
                """.formatted(RESPONSE_COLUMNS),
                this::mapResponse,
                userId,
                java.sql.Timestamp.from(now),
                userId,
                userId,
                userId,
                userId,
                userId,
                normalizedActivity,
                normalizedActivity,
                userId);
    }

    @Transactional
    public AvailabilityResponse update(UUID userId, UUID id, AvailabilityUpdateRequest request) {
        List<UUID> locked = jdbcTemplate.queryForList("""
                SELECT id FROM availability_posts WHERE id = ? AND user_id = ? FOR UPDATE
                """, UUID.class, id, userId);
        if (locked.isEmpty()) {
            throw notFound();
        }
        AvailabilityResponse current = findOwned(id, userId);
        Instant now = clock.instant();
        if (current.status() == AvailabilityStatus.EXPIRED) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Expired availability cannot be changed");
        }
        if (request.message() == null && request.visibility() == null
                && request.expiresAt() == null && request.status() == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "At least one field is required");
        }
        Instant expiresAt = request.expiresAt() == null ? current.expiresAt() : request.expiresAt();
        AvailabilityStatus status = request.status() == null ? current.status() : request.status();
        if (status == AvailabilityStatus.EXPIRED) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, "Expiry is managed by the server");
        }
        if (request.expiresAt() != null || status == AvailabilityStatus.OPEN) {
            validateExpiry(expiresAt, now);
        }
        jdbcTemplate.update("""
                UPDATE availability_posts
                SET message = ?, visibility = ?, expires_at = ?, status = ?, updated_at = ?
                WHERE id = ? AND user_id = ?
                """,
                request.message() == null ? current.message() : normalizeMessage(request.message()),
                request.visibility() == null ? current.visibility().name() : request.visibility().name(),
                java.sql.Timestamp.from(expiresAt),
                status.name(),
                java.sql.Timestamp.from(now),
                id,
                userId);
        if (status != AvailabilityStatus.OPEN) {
            invitationService.cancelForAvailability(id, now);
        }
        return findOwned(id, userId);
    }

    private AvailabilityResponse findOwned(UUID id, UUID userId) {
        List<AvailabilityResponse> rows = jdbcTemplate.query("""
                SELECT %s FROM availability_posts a
                JOIN player_profiles p ON p.user_id = a.user_id
                WHERE a.id = ? AND a.user_id = ?
                """.formatted(RESPONSE_COLUMNS), this::mapResponse, id, userId);
        return rows.stream().findFirst().orElseThrow(AvailabilityService::notFound);
    }

    private AvailabilityResponse mapResponse(java.sql.ResultSet resultSet, int rowNumber)
            throws java.sql.SQLException {
        return new AvailabilityResponse(
                resultSet.getObject("id", UUID.class),
                resultSet.getObject("user_id", UUID.class),
                resultSet.getString("username"),
                resultSet.getString("display_name"),
                resultSet.getString("activity_slug"),
                AvailabilityMode.valueOf(resultSet.getString("mode")),
                resultSet.getString("message"),
                AvailabilityVisibility.valueOf(resultSet.getString("visibility")),
                AvailabilityStatus.valueOf(resultSet.getString("status")),
                resultSet.getTimestamp("expires_at").toInstant(),
                resultSet.getTimestamp("created_at").toInstant(),
                instant(resultSet, "available_from"),
                instant(resultSet, "available_until"),
                resultSet.getString("platform"));
    }

    private static void validateExpiry(Instant expiresAt, Instant now) {
        if (!expiresAt.isAfter(now.plus(MIN_DURATION)) || expiresAt.isAfter(now.plus(MAX_DURATION))) {
            throw new ResponseStatusException(
                    HttpStatus.UNPROCESSABLE_ENTITY, "Expiry must be 15 minutes to 7 days in the future");
        }
    }

    private static String normalizeMessage(String message) {
        if (message == null) {
            return null;
        }
        String normalized = message.trim();
        return normalized.isEmpty() ? null : normalized;
    }

    private static ResponseStatusException notFound() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, "Availability post not found");
    }
}
