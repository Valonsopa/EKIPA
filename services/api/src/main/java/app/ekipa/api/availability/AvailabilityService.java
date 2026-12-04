package app.ekipa.api.availability;

import app.ekipa.api.error.ApiException;
import app.ekipa.api.error.ErrorCode;
import app.ekipa.api.block.BlockService;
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
    private final AvailabilityExpiryService expiryService;

    public AvailabilityService(
            JdbcTemplate jdbcTemplate,
            Clock clock,
            AvailabilityInvitationService invitationService,
            AvailabilityExpiryService expiryService) {
        this.jdbcTemplate = jdbcTemplate;
        this.clock = clock;
        this.invitationService = invitationService;
        this.expiryService = expiryService;
    }

    private static void validateAvailabilityWindow(
            Instant availableFrom, Instant availableUntil, Instant expiresAt, Instant now) {
        if ((availableFrom == null) != (availableUntil == null)) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, ErrorCode.UNPROCESSABLE, "Availability start and end must be provided together");
        }
        if (availableFrom != null
                && (!availableUntil.isAfter(now)
                    || !availableUntil.isAfter(availableFrom)
                    || availableUntil.isAfter(expiresAt))) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, ErrorCode.UNPROCESSABLE, "Availability window must not have ended and must end before expiry");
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
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, ErrorCode.ACTIVITY_NOT_ON_PROFILE);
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
        expiryService.expireDuePosts();
        String normalizedActivity = activitySlug == null || activitySlug.isBlank()
                ? null : activitySlug.trim().toLowerCase(Locale.ROOT);
        return jdbcTemplate.query(BlockService.sql("""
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
                AND (a.user_id = ? OR NOT_BLOCKED(?, a.user_id))
                AND (CAST(? AS VARCHAR) IS NULL OR a.activity_slug = CAST(? AS VARCHAR))
                ORDER BY CASE WHEN a.user_id = ? THEN 0 ELSE 1 END, a.expires_at, a.created_at DESC
                LIMIT 50
                """.formatted(RESPONSE_COLUMNS)),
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
        // A post removed by staff (admin panel, T07) stays closed: its author cannot reopen or edit it.
        if (jdbcTemplate.queryForObject("SELECT removed_at FROM availability_posts WHERE id = ?",
                java.sql.Timestamp.class, id) != null) {
            throw new ApiException(HttpStatus.CONFLICT, ErrorCode.CONFLICT, "The post was removed by a moderator");
        }
        AvailabilityResponse current = findOwned(id, userId);
        Instant now = clock.instant();
        if (current.status() == AvailabilityStatus.EXPIRED) {
            throw new ApiException(HttpStatus.CONFLICT, ErrorCode.CONFLICT, "Expired availability cannot be changed");
        }
        if (request.message() == null && request.visibility() == null
                && request.expiresAt() == null && request.status() == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, ErrorCode.BAD_REQUEST, "At least one field is required");
        }
        Instant expiresAt = request.expiresAt() == null ? current.expiresAt() : request.expiresAt();
        AvailabilityStatus status = request.status() == null ? current.status() : request.status();
        if (status == AvailabilityStatus.EXPIRED) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, ErrorCode.UNPROCESSABLE, "Expiry is managed by the server");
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
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, ErrorCode.UNPROCESSABLE, "Expiry must be 15 minutes to 7 days in the future");
        }
    }

    private static String normalizeMessage(String message) {
        if (message == null) {
            return null;
        }
        String normalized = message.trim();
        return normalized.isEmpty() ? null : normalized;
    }

    private static ApiException notFound() {
        return new ApiException(HttpStatus.NOT_FOUND, ErrorCode.NOT_FOUND, "Availability post not found");
    }
}
