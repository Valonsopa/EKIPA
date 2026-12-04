package app.ekipa.api.profile;

import app.ekipa.api.error.ErrorCode;
import app.ekipa.api.ratelimit.RateLimitExceededException;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class UserRateLimitService {
    private final JdbcTemplate jdbcTemplate;
    private final Clock clock;

    public UserRateLimitService(JdbcTemplate jdbcTemplate, Clock clock) {
        this.jdbcTemplate = jdbcTemplate;
        this.clock = clock;
    }

    @Transactional
    public void consume(UUID userId, String action, int limit, Duration window) {
        long windowSeconds = window.toSeconds();
        Instant now = clock.instant();
        Instant windowStart = Instant.ofEpochSecond(
                Math.floorDiv(now.getEpochSecond(), windowSeconds) * windowSeconds);

        jdbcTemplate.queryForObject("SELECT id FROM users WHERE id = ? FOR UPDATE", UUID.class, userId);
        jdbcTemplate.update("""
                DELETE FROM user_rate_limits
                WHERE user_id = ? AND action = ? AND window_start < ?
                """, userId, action, java.sql.Timestamp.from(windowStart));

        List<Integer> counts = jdbcTemplate.query("""
                SELECT request_count FROM user_rate_limits
                WHERE user_id = ? AND action = ? AND window_start = ?
                """,
                (resultSet, rowNumber) -> resultSet.getInt("request_count"),
                userId, action, java.sql.Timestamp.from(windowStart));

        if (!counts.isEmpty()) {
            int currentCount = counts.get(0);
            if (currentCount >= limit) {
                Duration retryAfter = Duration.between(now, windowStart.plus(window));
                throw new RateLimitExceededException(
                        retryAfter.isNegative() ? Duration.ZERO : retryAfter, ErrorCode.RATE_LIMITED);
            }
            jdbcTemplate.update("""
                    UPDATE user_rate_limits SET request_count = ?
                    WHERE user_id = ? AND action = ? AND window_start = ?
                    """, currentCount + 1, userId, action, java.sql.Timestamp.from(windowStart));
            return;
        }

        jdbcTemplate.update("""
                INSERT INTO user_rate_limits (user_id, action, window_start, request_count)
                VALUES (?, ?, ?, 1)
                """, userId, action, java.sql.Timestamp.from(windowStart));
    }
}
