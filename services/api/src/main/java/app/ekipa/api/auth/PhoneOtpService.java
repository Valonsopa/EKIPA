package app.ekipa.api.auth;

import app.ekipa.api.error.ApiException;
import app.ekipa.api.error.ErrorCode;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * One-time SMS codes for phone sign-in. Only a hash of each code is stored.
 * Limits (PROPOSED): a code expires after 10 minutes, allows 5 guesses, and a new code
 * can be requested for the same phone once a minute. On top of that, AuthController caps codes and guesses per
 * phone and per client address over longer windows (AuthRateLimiter, app.rate-limit.otp-*).
 */
@Service
public class PhoneOtpService {
    static final Duration CODE_LIFETIME = Duration.ofMinutes(10);
    static final Duration RESEND_COOLDOWN = Duration.ofMinutes(1);
    static final int MAX_ATTEMPTS = 5;

    private static final SecureRandom RANDOM = new SecureRandom();
    private final JdbcTemplate jdbcTemplate;
    private final SmsSender smsSender;
    private final Clock clock;

    public PhoneOtpService(JdbcTemplate jdbcTemplate, SmsSender smsSender, Clock clock) {
        this.jdbcTemplate = jdbcTemplate;
        this.smsSender = smsSender;
        this.clock = clock;
    }

    @Transactional
    public void start(PhoneOtpRequest request) {
        if (!smsSender.isAvailable()) {
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, ErrorCode.SMS_NOT_CONFIGURED);
        }
        String phone = request.phone();
        Instant now = clock.instant();
        String code = String.format(Locale.ROOT, "%06d", RANDOM.nextInt(1_000_000));
        String codeHash = TokenHasher.hash(code);
        Timestamp expiresAt = Timestamp.from(now.plus(CODE_LIFETIME));

        // Replace an existing challenge only when its cooldown has passed (single atomic UPDATE).
        int replaced = jdbcTemplate.update("""
                UPDATE phone_otp_challenges
                SET code_hash = ?, expires_at = ?, attempts = 0,
                    requested_at = ?, updated_at = ?
                WHERE phone_normalized = ? AND requested_at <= ?
                """,
                codeHash, expiresAt, Timestamp.from(now), Timestamp.from(now),
                phone, Timestamp.from(now.minus(RESEND_COOLDOWN)));
        if (replaced == 0) {
            Integer existing = jdbcTemplate.queryForObject(
                    "SELECT COUNT(*) FROM phone_otp_challenges WHERE phone_normalized = ?",
                    Integer.class, phone);
            if (existing != null && existing > 0) {
                throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, ErrorCode.SMS_RATE_LIMITED);
            }
            try {
                jdbcTemplate.update("""
                        INSERT INTO phone_otp_challenges
                            (phone_normalized, code_hash, expires_at, attempts, requested_at, updated_at)
                        VALUES (?, ?, ?, 0, ?, ?)
                        """,
                        phone, codeHash, expiresAt, Timestamp.from(now), Timestamp.from(now));
            } catch (DuplicateKeyException exception) {
                throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, ErrorCode.SMS_RATE_LIMITED);
            }
        }
        smsSender.sendCode(phone, code);
    }

    /**
     * Checks a code. The attempt counter is incremented atomically before the comparison, so
     * parallel guesses cannot exceed {@link #MAX_ATTEMPTS}. Returns false instead of throwing so
     * that the counted attempt is committed.
     */
    @Transactional
    public boolean verify(PhoneOtpVerifyRequest request) {
        String phone = request.phone();
        Timestamp now = Timestamp.from(clock.instant());
        int counted = jdbcTemplate.update("""
                UPDATE phone_otp_challenges
                SET attempts = attempts + 1, updated_at = ?
                WHERE phone_normalized = ? AND attempts < ? AND expires_at > ?
                """, now, phone, MAX_ATTEMPTS, now);
        if (counted != 1) {
            return false;
        }
        List<String> hashes = jdbcTemplate.queryForList(
                "SELECT code_hash FROM phone_otp_challenges WHERE phone_normalized = ?",
                String.class, phone);
        if (hashes.isEmpty()) {
            return false;
        }
        byte[] expected = HexFormat.of().parseHex(hashes.getFirst());
        byte[] actual = HexFormat.of().parseHex(TokenHasher.hash(request.code()));
        if (!MessageDigest.isEqual(expected, actual)) {
            return false;
        }
        int deleted = jdbcTemplate.update(
                "DELETE FROM phone_otp_challenges WHERE phone_normalized = ? AND code_hash = ?",
                phone, hashes.getFirst());
        return deleted == 1;
    }
}
