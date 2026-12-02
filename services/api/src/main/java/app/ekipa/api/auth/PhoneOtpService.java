package app.ekipa.api.auth;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.HexFormat;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class PhoneOtpService {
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
            throw new ResponseStatusException(
                    HttpStatus.SERVICE_UNAVAILABLE, "SMS provider is not configured");
        }
        String phone = request.phone();
        Instant now = clock.instant();
        List<Instant> recent = jdbcTemplate.query("""
                SELECT requested_at FROM phone_otp_challenges
                WHERE phone_normalized = ?
                """,
                (resultSet, rowNumber) -> resultSet.getTimestamp("requested_at").toInstant(),
                phone);
        if (!recent.isEmpty() && !recent.getFirst().isBefore(now.minus(1, ChronoUnit.MINUTES))) {
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, "SMS code request is rate limited");
        }

        String code = String.format("%06d", RANDOM.nextInt(1_000_000));
        Instant expiresAt = now.plus(10, ChronoUnit.MINUTES);
        int updated = jdbcTemplate.update("""
                UPDATE phone_otp_challenges
                SET code_hash = ?, expires_at = ?, attempts = 0,
                    requested_at = ?, updated_at = ?
                WHERE phone_normalized = ?
                """,
                TokenHasher.hash(code), Timestamp.from(expiresAt), Timestamp.from(now),
                Timestamp.from(now), phone);
        if (updated == 0) {
            jdbcTemplate.update("""
                    INSERT INTO phone_otp_challenges
                        (phone_normalized, code_hash, expires_at, attempts, requested_at, updated_at)
                    VALUES (?, ?, ?, 0, ?, ?)
                    """,
                    phone, TokenHasher.hash(code), Timestamp.from(expiresAt),
                    Timestamp.from(now), Timestamp.from(now));
        }
        smsSender.sendCode(phone, code);
    }

    public boolean verify(PhoneOtpVerifyRequest request) {
        String phone = request.phone();
        Instant now = clock.instant();
        List<Challenge> challenges = jdbcTemplate.query("""
                SELECT code_hash, expires_at, attempts
                FROM phone_otp_challenges
                WHERE phone_normalized = ?
                """,
                (resultSet, rowNumber) -> new Challenge(
                        resultSet.getString("code_hash"),
                        resultSet.getTimestamp("expires_at").toInstant(),
                        resultSet.getInt("attempts")),
                phone);
        Challenge challenge = challenges.stream().findFirst().orElse(null);
        if (challenge == null || challenge.expiresAt().isBefore(now) || challenge.attempts() >= 5) {
            return false;
        }
        byte[] expected = HexFormat.of().parseHex(challenge.codeHash());
        byte[] actual = HexFormat.of().parseHex(TokenHasher.hash(request.code()));
        if (!MessageDigest.isEqual(expected, actual)) {
            jdbcTemplate.update("""
                    UPDATE phone_otp_challenges
                    SET attempts = attempts + 1,
                        updated_at = ?
                    WHERE phone_normalized = ? AND attempts < 5
                    """, Timestamp.from(now), phone);
            return false;
        }
        jdbcTemplate.update("DELETE FROM phone_otp_challenges WHERE phone_normalized = ?", phone);
        return true;
    }

    private record Challenge(String codeHash, Instant expiresAt, int attempts) {}
}
