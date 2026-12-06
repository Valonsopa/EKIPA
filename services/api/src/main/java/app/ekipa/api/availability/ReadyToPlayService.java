package app.ekipa.api.availability;

import app.ekipa.api.block.BlockService;
import app.ekipa.api.error.ApiException;
import app.ekipa.api.error.ErrorCode;
import app.ekipa.api.error.FieldErrorCode;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Home "Ready to Play" toggle (T15). One source of truth: it creates and closes ordinary availability posts flagged as
 * quick sessions, visible to friends. Switching on twice never makes a second session; every session expires by itself.
 * Durations are the proposed decision D1 (1, 2, 4 or 8 hours, default 2) and are configurable.
 */
@Service
public class ReadyToPlayService {
    private final JdbcTemplate jdbc;
    private final Clock clock;
    private final AvailabilityService availability;
    private final AvailabilityExpiryService expiry;
    private final List<Integer> allowed;
    private final int defaultMinutes;

    public ReadyToPlayService(JdbcTemplate jdbc, Clock clock, AvailabilityService availability, AvailabilityExpiryService expiry,
            @Value("${ekipa.ready.allowed-minutes:60,120,240,480}") List<Integer> allowed,
            @Value("${ekipa.ready.default-minutes:120}") int defaultMinutes) {
        this.jdbc = jdbc;
        this.clock = clock;
        this.availability = availability;
        this.expiry = expiry;
        this.allowed = allowed;
        this.defaultMinutes = defaultMinutes;
    }

    @Transactional
    public ReadyToPlayResponse status(UUID userId) {
        expiry.expireDuePosts();
        return respond(open(userId));
    }

    @Transactional
    public ReadyToPlayResponse start(UUID userId, ReadyToPlayRequest request) {
        // Serialise concurrent toggles of the same player.
        jdbc.queryForList("SELECT user_id FROM player_profiles WHERE user_id = ? FOR UPDATE", UUID.class, userId);
        expiry.expireDuePosts();
        OpenSession existing = open(userId);
        if (existing != null) {
            return respond(existing);
        }
        int minutes = request != null && request.durationMinutes() != null ? request.durationMinutes() : defaultMinutes;
        if (!allowed.contains(minutes)) {
            throw ApiException.invalidField("durationMinutes", FieldErrorCode.INVALID);
        }
        String slug = request != null && request.activitySlug() != null && !request.activitySlug().isBlank()
                ? request.activitySlug().trim().toLowerCase(Locale.ROOT)
                : jdbc.queryForList("SELECT activity_slug FROM player_activities WHERE user_id = ? ORDER BY activity_slug", String.class, userId)
                        .stream().findFirst()
                        .orElseThrow(() -> new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, ErrorCode.ACTIVITY_NOT_ON_PROFILE));
        Instant expires = clock.instant().plus(Duration.ofMinutes(minutes));
        AvailabilityResponse created = availability.create(userId, new AvailabilityCreateRequest(
                slug, AvailabilityMode.INDIVIDUAL_LTP, null, AvailabilityVisibility.FRIENDS, expires, null, null, null));
        jdbc.update("UPDATE availability_posts SET quick_session = TRUE WHERE id = ?", created.id());
        return respond(open(userId));
    }

    @Transactional
    public ReadyToPlayResponse stop(UUID userId) {
        jdbc.queryForList("SELECT user_id FROM player_profiles WHERE user_id = ? FOR UPDATE", UUID.class, userId);
        OpenSession existing = open(userId);
        if (existing != null) {
            availability.update(userId, existing.id(), new AvailabilityUpdateRequest(null, null, null, AvailabilityStatus.CLOSED));
        }
        return respond(null);
    }

    /** Friends who are ready right now. Blocked players never appear. */
    @Transactional
    public List<FriendReadyResponse> friendsReady(UUID viewerId) {
        expiry.expireDuePosts();
        return jdbc.query(BlockService.sql("""
                SELECT a.user_id, p.username, p.display_name, a.activity_slug, a.expires_at
                FROM availability_posts a JOIN player_profiles p ON p.user_id = a.user_id
                WHERE a.quick_session = TRUE AND a.status = 'OPEN' AND a.expires_at > ? AND a.removed_at IS NULL
                  AND EXISTS (SELECT 1 FROM friendships f
                              WHERE (f.low_user_id = ? AND f.high_user_id = a.user_id) OR (f.high_user_id = ? AND f.low_user_id = a.user_id))
                  AND NOT_BLOCKED(?, a.user_id)
                ORDER BY a.expires_at, LOWER(p.username)
                LIMIT 50
                """), (rs, i) -> new FriendReadyResponse(rs.getObject("user_id", UUID.class), rs.getString("username"),
                rs.getString("display_name"), rs.getString("activity_slug"), rs.getTimestamp("expires_at").toInstant()),
                Timestamp.from(clock.instant()), viewerId, viewerId, viewerId, viewerId);
    }

    private OpenSession open(UUID userId) {
        List<OpenSession> rows = jdbc.query("""
                SELECT id, activity_slug, expires_at FROM availability_posts
                WHERE user_id = ? AND quick_session = TRUE AND status = 'OPEN' AND expires_at > ? AND removed_at IS NULL
                ORDER BY created_at DESC
                """, (rs, i) -> new OpenSession(rs.getObject("id", UUID.class), rs.getString("activity_slug"),
                rs.getTimestamp("expires_at").toInstant()), userId, Timestamp.from(clock.instant()));
        return rows.isEmpty() ? null : rows.get(0);
    }

    private ReadyToPlayResponse respond(OpenSession s) {
        return new ReadyToPlayResponse(s != null, s == null ? null : s.id(), s == null ? null : s.slug(),
                s == null ? null : s.expiresAt(), allowed, defaultMinutes);
    }

    private record OpenSession(UUID id, String slug, Instant expiresAt) {
    }
}
