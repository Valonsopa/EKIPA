package app.ekipa.api.ratelimit;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.HexFormat;
import java.util.Locale;
import java.util.Map;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Fixed-window request counters for sign-in and one-time codes, kept in PostgreSQL ({@code auth_rate_limits}) so
 * that every server instance shares them and a restart does not reset them.
 *
 * <p>Keys are stored only as SHA-256 hashes, so the table never holds email addresses, phone numbers or client
 * addresses. Each count is committed in its own transaction: a failed sign-in still counts even though the
 * sign-in itself rolls back.
 *
 * <p>Call it before the request's own transaction starts (from the controller). Inside a transaction the count would
 * need a second database connection while the first is held, so a burst of requests could exhaust the connection
 * pool and stop the whole API; {@link #consume} therefore refuses to run inside one.
 */
@Service
@EnableConfigurationProperties(RateLimitProperties.class)
public class AuthRateLimiter {
    private final JdbcTemplate jdbcTemplate;
    private final Clock clock;
    private final Map<RateLimitRule, RateLimitProperties.Limit> limits;
    private final TransactionTemplate ownTransaction;

    public AuthRateLimiter(
            JdbcTemplate jdbcTemplate,
            Clock clock,
            RateLimitProperties properties,
            PlatformTransactionManager transactionManager) {
        this.jdbcTemplate = jdbcTemplate;
        this.clock = clock;
        this.limits = properties.byRule();
        this.ownTransaction = new TransactionTemplate(transactionManager);
        this.ownTransaction.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
    }

    /**
     * Counts one request for {@code key} under {@code rule}.
     *
     * @throws RateLimitExceededException when the limit of the current window is already used up
     * @throws IllegalStateException when called inside a transaction
     */
    public void consume(RateLimitRule rule, String key) {
        if (TransactionSynchronizationManager.isActualTransactionActive()) {
            throw new IllegalStateException("AuthRateLimiter.consume must be called before the request's transaction "
                    + "starts, not inside it (it would hold two database connections)");
        }
        RateLimitProperties.Limit limit = limits.get(rule);
        long windowSeconds = limit.window().toSeconds();
        Instant now = clock.instant();
        Instant windowStart = Instant.ofEpochSecond(Math.floorDiv(now.getEpochSecond(), windowSeconds) * windowSeconds);
        String keyHash = hash(rule, key);
        boolean allowed;
        try {
            allowed = Boolean.TRUE.equals(ownTransaction.execute(status -> count(rule, keyHash, windowStart, limit)));
        } catch (DuplicateKeyException firstRequestRace) {
            // Another request created this window's row at the same moment; now it exists, so count against it.
            allowed = Boolean.TRUE.equals(ownTransaction.execute(status -> count(rule, keyHash, windowStart, limit)));
        }
        if (!allowed) {
            Duration retryAfter = Duration.between(now, windowStart.plusSeconds(windowSeconds));
            throw new RateLimitExceededException(retryAfter.isNegative() ? Duration.ZERO : retryAfter);
        }
    }

    private boolean count(RateLimitRule rule, String keyHash, Instant windowStart, RateLimitProperties.Limit limit) {
        Timestamp window = Timestamp.from(windowStart);
        // Atomic on PostgreSQL: concurrent updates of the same row are serialised and re-check the count.
        int counted = jdbcTemplate.update("""
                UPDATE auth_rate_limits SET request_count = request_count + 1
                WHERE rule = ? AND key_hash = ? AND window_start = ? AND request_count < ?
                """, rule.name(), keyHash, window, limit.max());
        if (counted == 1) {
            return true;
        }
        Integer existing = jdbcTemplate.queryForObject("""
                SELECT COUNT(*) FROM auth_rate_limits WHERE rule = ? AND key_hash = ? AND window_start = ?
                """, Integer.class, rule.name(), keyHash, window);
        if (existing != null && existing > 0) {
            return false;
        }
        jdbcTemplate.update("""
                INSERT INTO auth_rate_limits (rule, key_hash, window_start, request_count) VALUES (?, ?, ?, 1)
                """, rule.name(), keyHash, window);
        return true;
    }

    /** Deletes counters of windows that ended long ago (no window is longer than a day). */
    @Scheduled(fixedDelayString = "PT1H", initialDelayString = "PT5M")
    public void deleteOldWindows() {
        jdbcTemplate.update("DELETE FROM auth_rate_limits WHERE window_start < ?",
                Timestamp.from(clock.instant().minus(RateLimitProperties.MAX_WINDOW.multipliedBy(2))));
    }

    private static String hash(RateLimitRule rule, String key) {
        String normalized = key == null ? "" : key.trim().toLowerCase(Locale.ROOT);
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256")
                    .digest((rule.name() + "\n" + normalized).getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException exception) {
            throw new IllegalStateException("SHA-256 is required by the Java runtime", exception);
        }
    }
}
