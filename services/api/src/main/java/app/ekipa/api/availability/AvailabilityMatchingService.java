package app.ekipa.api.availability;

import java.time.Clock;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class AvailabilityMatchingService {
    private static final int MAX_RESULTS = 50;

    private final JdbcTemplate jdbcTemplate;
    private final Clock clock;

    public AvailabilityMatchingService(JdbcTemplate jdbcTemplate, Clock clock) {
        this.jdbcTemplate = jdbcTemplate;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public List<AvailabilityMatchResponse> findMatches(UUID userId, String activitySlug) {
        String normalizedActivity = activitySlug == null || activitySlug.isBlank()
                ? null : activitySlug.trim().toLowerCase(Locale.ROOT);
        if (normalizedActivity != null && normalizedActivity.length() > 80) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Activity filter is too long");
        }
        Instant now = clock.instant();
        List<AvailabilityMatchResponse> matches = jdbcTemplate.query("""
                SELECT source.id AS source_id, candidate.id, candidate.user_id,
                       candidate_profile.username, candidate_profile.display_name,
                       candidate.activity_slug, source.mode AS source_mode, candidate.mode,
                       candidate.available_from, candidate.available_until, candidate.platform,
                       CASE WHEN candidate_profile.visibility = 'PUBLIC' THEN candidate_profile.city ELSE NULL END AS city,
                       candidate.message, candidate.expires_at,
                       CASE WHEN source_profile.visibility = 'PUBLIC'
                                  AND candidate_profile.visibility = 'PUBLIC'
                                  AND source_profile.city IS NOT NULL
                                  AND LOWER(source_profile.city) = LOWER(candidate_profile.city)
                            THEN TRUE ELSE FALSE END AS same_city
                FROM availability_posts source
                JOIN player_profiles source_profile ON source_profile.user_id = source.user_id
                JOIN availability_posts candidate
                    ON candidate.activity_slug = source.activity_slug
                    AND candidate.mode <> source.mode
                JOIN player_profiles candidate_profile ON candidate_profile.user_id = candidate.user_id
                WHERE source.user_id = ?
                    AND source.status = 'OPEN' AND source.expires_at > ?
                    AND candidate.user_id <> source.user_id
                    AND candidate.status = 'OPEN' AND candidate.expires_at > ?
                    AND (source.available_until IS NULL OR source.available_until > ?)
                    AND (candidate.available_until IS NULL OR candidate.available_until > ?)
                    AND (source.available_from IS NULL OR candidate.available_from IS NULL
                         OR (source.available_from < candidate.available_until
                             AND candidate.available_from < source.available_until))
                    AND (source.platform IS NULL OR candidate.platform IS NULL
                         OR LOWER(source.platform) = LOWER(candidate.platform))
                    AND (CAST(? AS VARCHAR) IS NULL OR source.activity_slug = CAST(? AS VARCHAR))
                    AND (candidate.visibility = 'PUBLIC' OR (
                        candidate.visibility = 'FRIENDS' AND EXISTS (
                            SELECT 1 FROM friendships f
                            WHERE (f.low_user_id = ? AND f.high_user_id = candidate.user_id)
                                OR (f.high_user_id = ? AND f.low_user_id = candidate.user_id)
                        )
                    ))
                    AND NOT EXISTS (
                        SELECT 1 FROM user_blocks b
                        WHERE (b.blocker_user_id = source.user_id AND b.blocked_user_id = candidate.user_id)
                            OR (b.blocker_user_id = candidate.user_id AND b.blocked_user_id = source.user_id)
                    )
                ORDER BY same_city DESC, candidate.expires_at, LOWER(candidate_profile.username)
                LIMIT ?
                """,
                (resultSet, rowNumber) -> new AvailabilityMatchResponse(
                        resultSet.getObject("source_id", UUID.class),
                        resultSet.getObject("id", UUID.class),
                        resultSet.getObject("user_id", UUID.class),
                        resultSet.getString("username"),
                        resultSet.getString("display_name"),
                        resultSet.getString("activity_slug"),
                        AvailabilityMode.valueOf(resultSet.getString("source_mode")),
                        AvailabilityMode.valueOf(resultSet.getString("mode")),
                        resultSet.getString("city"),
                        resultSet.getString("message"),
                        resultSet.getTimestamp("expires_at").toInstant(),
                        resultSet.getBoolean("same_city"),
                        timestamp(resultSet, "available_from"),
                        timestamp(resultSet, "available_until"),
                        resultSet.getString("platform")),
                userId,
                java.sql.Timestamp.from(now),
                java.sql.Timestamp.from(now),
                java.sql.Timestamp.from(now),
                java.sql.Timestamp.from(now),
                normalizedActivity,
                normalizedActivity,
                userId,
                userId,
                MAX_RESULTS);
        LinkedHashMap<UUID, AvailabilityMatchResponse> uniqueByPost = new LinkedHashMap<>();
        matches.forEach(match -> uniqueByPost.putIfAbsent(match.id(), match));
        return List.copyOf(uniqueByPost.values());
    }

    private static Instant timestamp(java.sql.ResultSet resultSet, String column) throws java.sql.SQLException {
        java.sql.Timestamp value = resultSet.getTimestamp(column);
        return value == null ? null : value.toInstant();
    }
}
