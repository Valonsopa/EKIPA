package app.ekipa.api.auth;

import app.ekipa.api.error.ApiException;
import app.ekipa.api.error.ErrorCode;
import app.ekipa.api.error.FieldErrorCode;
import app.ekipa.api.security.AuthPrincipal;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.Base64;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AuthService {
    private static final SecureRandom RANDOM = new SecureRandom();
    private static final int MINIMUM_AGE_YEARS = 18;
    private final JdbcTemplate jdbcTemplate;
    private final PasswordEncoder passwordEncoder;
    private final VerificationCodeDelivery verificationCodeDelivery;
    private final Clock clock;
    private final int accessTokenMinutes;
    private final int refreshTokenDays;
    private final int verificationCodeMinutes;
    /** A real hash that no password matches, checked when the email is unknown so both failures take as long. */
    private final String unknownAccountHash;

    public AuthService(
            JdbcTemplate jdbcTemplate,
            PasswordEncoder passwordEncoder,
            VerificationCodeDelivery verificationCodeDelivery,
            Clock clock,
            @Value("${app.auth.access-token-minutes:15}") int accessTokenMinutes,
            @Value("${app.auth.refresh-token-days:30}") int refreshTokenDays,
            @Value("${app.auth.verification-code-minutes:15}") int verificationCodeMinutes) {
        this.jdbcTemplate = jdbcTemplate;
        this.passwordEncoder = passwordEncoder;
        this.verificationCodeDelivery = verificationCodeDelivery;
        this.clock = clock;
        this.accessTokenMinutes = accessTokenMinutes;
        this.refreshTokenDays = refreshTokenDays;
        this.verificationCodeMinutes = verificationCodeMinutes;
        this.unknownAccountHash = passwordEncoder.encode(newOpaqueToken());
    }

    @Transactional
    public RegistrationResponse register(RegistrationRequest request) {
        if (request.password().getBytes(StandardCharsets.UTF_8).length > 72) {
            throw ApiException.invalidField("password", FieldErrorCode.TOO_LONG);
        }

        LocalDate dateOfBirth = request.dateOfBirth();
        if (dateOfBirth != null) {
            LocalDate today = LocalDate.ofInstant(clock.instant(), ZoneOffset.UTC);
            if (dateOfBirth.isAfter(today) || dateOfBirth.isBefore(today.minusYears(120))) {
                throw ApiException.invalidField("dateOfBirth", FieldErrorCode.INVALID);
            }
            if (dateOfBirth.isAfter(today.minusYears(MINIMUM_AGE_YEARS))) {
                throw ApiException.invalidField("dateOfBirth", FieldErrorCode.INVALID);
            }
        }

        UUID userId = UUID.randomUUID();
        String email = normalizeEmail(request.email());
        String username = request.username().trim();
        String usernameNormalized = username.toLowerCase(Locale.ROOT);
        String code = newVerificationCode();
        Instant now = clock.instant();
        // The app tells the user which of the two is taken (contract section 1). The unique indexes still decide
        // a race between two registrations; the loser gets the generic CONFLICT.
        if (exists("SELECT COUNT(*) FROM users WHERE email_normalized = ?", email)) {
            throw new ApiException(HttpStatus.CONFLICT, ErrorCode.EMAIL_TAKEN);
        }
        if (exists("SELECT COUNT(*) FROM player_profiles WHERE username_normalized = ?", usernameNormalized)) {
            throw new ApiException(HttpStatus.CONFLICT, ErrorCode.USERNAME_TAKEN);
        }
        try {
            jdbcTemplate.update("""
                    INSERT INTO users
                        (id, email, email_normalized, password_hash, email_verified,
                         verification_code_hash, verification_expires_at, created_at)
                    VALUES (?, ?, ?, ?, FALSE, ?, ?, ?)
                    """,
                    userId,
                    email,
                    email,
                    passwordEncoder.encode(request.password()),
                    TokenHasher.hash(code),
                    Timestamp.from(now.plus(verificationCodeMinutes, ChronoUnit.MINUTES)),
                    Timestamp.from(now));
            jdbcTemplate.update("""
                    INSERT INTO player_profiles
                        (user_id, username, username_normalized, display_name, locale, visibility,
                         created_at, updated_at, date_of_birth)
                    VALUES (?, ?, ?, ?, ?, 'PUBLIC', ?, ?, ?)
                    """,
                    userId,
                    username,
                    usernameNormalized,
                    request.displayName().trim(),
                    request.locale(),
                    Timestamp.from(now),
                    Timestamp.from(now),
                    dateOfBirth == null ? null : java.sql.Date.valueOf(dateOfBirth));
        } catch (DuplicateKeyException exception) {
            throw new ApiException(HttpStatus.CONFLICT, ErrorCode.CONFLICT, "Email or username was taken concurrently");
        }

        verificationCodeDelivery.send(userId, email, code);
        return new RegistrationResponse(
                userId,
                email,
                true,
                verificationCodeDelivery.debugCodeFor(userId).orElse(null));
    }

    public VerificationResponse verifyEmail(VerifyEmailRequest request) {
        String email = normalizeEmail(request.email());
        List<VerificationRecord> records = jdbcTemplate.query("""
                SELECT id, email_verified, verification_code_hash, verification_expires_at
                FROM users WHERE email_normalized = ?
                """,
                (resultSet, rowNumber) -> new VerificationRecord(
                        resultSet.getObject("id", UUID.class),
                        resultSet.getBoolean("email_verified"),
                        resultSet.getString("verification_code_hash"),
                        resultSet.getTimestamp("verification_expires_at") == null
                                ? null : resultSet.getTimestamp("verification_expires_at").toInstant()),
                email);
        VerificationRecord record = records.stream().findFirst()
                .orElseThrow(() -> new ApiException(HttpStatus.BAD_REQUEST, ErrorCode.VERIFICATION_CODE_INVALID, "Invalid verification code"));
        if (record.emailVerified()) {
            return new VerificationResponse(true);
        }

        Instant now = clock.instant();
        if (record.codeHash() == null || record.expiresAt() == null || !record.expiresAt().isAfter(now)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, ErrorCode.VERIFICATION_CODE_INVALID, "Invalid or expired verification code");
        }
        byte[] expected = HexFormat.of().parseHex(record.codeHash());
        byte[] actual = HexFormat.of().parseHex(TokenHasher.hash(request.code()));
        if (!MessageDigest.isEqual(expected, actual)) {
            jdbcTemplate.update("""
                    UPDATE users
                    SET verification_attempts = verification_attempts + 1,
                        verification_code_hash = CASE
                            WHEN verification_attempts + 1 >= 5 THEN NULL
                            ELSE verification_code_hash END,
                        verification_expires_at = CASE
                            WHEN verification_attempts + 1 >= 5 THEN NULL
                            ELSE verification_expires_at END
                    WHERE id = ? AND email_verified = FALSE AND verification_code_hash = ?
                        AND verification_attempts < 5
                    """, record.userId(), record.codeHash());
            throw new ApiException(HttpStatus.BAD_REQUEST, ErrorCode.VERIFICATION_CODE_INVALID, "Invalid or expired verification code");
        }
        int verified = jdbcTemplate.update("""
                UPDATE users
                SET email_verified = TRUE, verification_code_hash = NULL,
                    verification_expires_at = NULL, verification_attempts = 0
                WHERE id = ? AND email_verified = FALSE AND verification_code_hash = ?
                    AND verification_expires_at > ?
                """, record.userId(), record.codeHash(), Timestamp.from(now));
        if (verified != 1) {
            throw new ApiException(HttpStatus.BAD_REQUEST, ErrorCode.VERIFICATION_CODE_INVALID, "Invalid or expired verification code");
        }
        return new VerificationResponse(true);
    }

    /**
     * Sends a new email verification code to an account that has not verified its email yet. The answer is the same
     * whether or not the address has an account, is already verified or asked less than a minute ago, so it cannot
     * be used to find out which addresses are registered. The dev and test profiles return the code in
     * {@code debugVerificationCode}, like registration.
     */
    @Transactional
    public ForgotPasswordResponse resendVerification(ResendVerificationRequest request) {
        if (!verificationCodeDelivery.isAvailable()) {
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, ErrorCode.EMAIL_NOT_CONFIGURED);
        }
        String email = normalizeEmail(request.email());
        List<ResendRecord> users = jdbcTemplate.query("""
                SELECT id, email, email_verified, verification_expires_at
                FROM users WHERE email_normalized = ? FOR UPDATE
                """,
                (resultSet, rowNumber) -> new ResendRecord(
                        resultSet.getObject("id", UUID.class),
                        resultSet.getString("email"),
                        resultSet.getBoolean("email_verified"),
                        resultSet.getTimestamp("verification_expires_at") == null
                                ? null : resultSet.getTimestamp("verification_expires_at").toInstant()),
                email);
        ResendRecord user = users.stream().findFirst().orElse(null);
        if (user == null || user.emailVerified()) {
            return new ForgotPasswordResponse(true, null);
        }
        Instant now = clock.instant();
        // The last code was sent when its expiry was set: at most one new code per minute.
        if (user.expiresAt() != null
                && user.expiresAt().minus(verificationCodeMinutes, ChronoUnit.MINUTES)
                        .isAfter(now.minus(1, ChronoUnit.MINUTES))) {
            return new ForgotPasswordResponse(true, null);
        }
        String code = newVerificationCode();
        jdbcTemplate.update("""
                UPDATE users
                SET verification_code_hash = ?, verification_expires_at = ?, verification_attempts = 0
                WHERE id = ? AND email_verified = FALSE
                """,
                TokenHasher.hash(code),
                Timestamp.from(now.plus(verificationCodeMinutes, ChronoUnit.MINUTES)),
                user.userId());
        verificationCodeDelivery.send(user.userId(), user.email(), code);
        return new ForgotPasswordResponse(
                true,
                verificationCodeDelivery.debugCodeFor(user.userId()).orElse(null));
    }

    @Transactional
    public ForgotPasswordResponse forgotPassword(ForgotPasswordRequest request) {
        if (!verificationCodeDelivery.isAvailable()) {
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, ErrorCode.EMAIL_NOT_CONFIGURED);
        }

        String email = normalizeEmail(request.email());
        List<PasswordResetRequestRecord> users = jdbcTemplate.query("""
                SELECT id, email, email_verified, password_reset_requested_at
                FROM users WHERE email_normalized = ?
                """,
                (resultSet, rowNumber) -> new PasswordResetRequestRecord(
                        resultSet.getObject("id", UUID.class),
                        resultSet.getString("email"),
                        resultSet.getBoolean("email_verified"),
                        resultSet.getTimestamp("password_reset_requested_at") == null
                                ? null : resultSet.getTimestamp("password_reset_requested_at").toInstant()),
                email);
        PasswordResetRequestRecord user = users.stream().findFirst().orElse(null);
        if (user == null || !user.emailVerified()) {
            return new ForgotPasswordResponse(true, null);
        }

        Instant now = clock.instant();
        Instant resendAfter = now.minus(1, ChronoUnit.MINUTES);
        if (user.lastRequestedAt() != null && !user.lastRequestedAt().isBefore(resendAfter)) {
            return new ForgotPasswordResponse(true, null);
        }

        String code = newVerificationCode();
        int updated = jdbcTemplate.update("""
                UPDATE users
                SET password_reset_code_hash = ?, password_reset_expires_at = ?,
                    password_reset_attempts = 0, password_reset_requested_at = ?
                WHERE id = ? AND email_verified = TRUE
                    AND (password_reset_requested_at IS NULL OR password_reset_requested_at < ?)
                """,
                TokenHasher.hash(code),
                Timestamp.from(now.plus(verificationCodeMinutes, ChronoUnit.MINUTES)),
                Timestamp.from(now),
                user.userId(),
                Timestamp.from(resendAfter));
        if (updated != 1) {
            return new ForgotPasswordResponse(true, null);
        }

        verificationCodeDelivery.send(user.userId(), user.email(), code);
        return new ForgotPasswordResponse(
                true,
                verificationCodeDelivery.debugCodeFor(user.userId()).orElse(null));
    }

    @Transactional
    public boolean resetPassword(ResetPasswordRequest request) {
        if (request.newPassword().getBytes(StandardCharsets.UTF_8).length > 72) {
            throw ApiException.invalidField("newPassword", FieldErrorCode.TOO_LONG);
        }

        String email = normalizeEmail(request.email());
        List<PasswordResetRecord> users = jdbcTemplate.query("""
                SELECT id, password_reset_code_hash, password_reset_expires_at, password_reset_attempts
                FROM users WHERE email_normalized = ? AND email_verified = TRUE
                """,
                (resultSet, rowNumber) -> new PasswordResetRecord(
                        resultSet.getObject("id", UUID.class),
                        resultSet.getString("password_reset_code_hash"),
                        resultSet.getTimestamp("password_reset_expires_at") == null
                                ? null : resultSet.getTimestamp("password_reset_expires_at").toInstant(),
                        resultSet.getInt("password_reset_attempts")),
                email);
        PasswordResetRecord user = users.stream().findFirst().orElse(null);
        if (user == null || user.codeHash() == null || user.expiresAt() == null || user.attempts() >= 5) {
            return false;
        }

        Instant now = clock.instant();
        if (!user.expiresAt().isAfter(now)) {
            jdbcTemplate.update("""
                    UPDATE users
                    SET password_reset_code_hash = NULL, password_reset_expires_at = NULL,
                        password_reset_attempts = 0
                    WHERE id = ? AND password_reset_code_hash = ? AND password_reset_expires_at <= ?
                    """, user.userId(), user.codeHash(), Timestamp.from(now));
            return false;
        }

        byte[] expected = HexFormat.of().parseHex(user.codeHash());
        byte[] actual = HexFormat.of().parseHex(TokenHasher.hash(request.code()));
        if (!MessageDigest.isEqual(expected, actual)) {
            jdbcTemplate.update("""
                    UPDATE users
                    SET password_reset_attempts = password_reset_attempts + 1,
                        password_reset_code_hash = CASE
                            WHEN password_reset_attempts + 1 >= 5 THEN NULL
                            ELSE password_reset_code_hash END,
                        password_reset_expires_at = CASE
                            WHEN password_reset_attempts + 1 >= 5 THEN NULL
                            ELSE password_reset_expires_at END
                    WHERE id = ? AND password_reset_code_hash = ? AND password_reset_attempts < 5
                    """, user.userId(), user.codeHash());
            return false;
        }

        int updated = jdbcTemplate.update("""
                UPDATE users
                SET password_hash = ?, password_reset_code_hash = NULL,
                    password_reset_expires_at = NULL, password_reset_attempts = 0,
                    password_reset_requested_at = NULL
                WHERE id = ? AND password_reset_code_hash = ?
                    AND password_reset_expires_at > ? AND password_reset_attempts < 5
                """,
                passwordEncoder.encode(request.newPassword()),
                user.userId(),
                user.codeHash(),
                Timestamp.from(now));
        if (updated != 1) {
            return false;
        }
        jdbcTemplate.update("""
                UPDATE user_sessions SET revoked_at = ?
                WHERE user_id = ? AND revoked_at IS NULL
                """, Timestamp.from(now), user.userId());
        return true;
    }

    @Transactional
    public TokenResponse login(LoginRequest request) {
        if (request.password().getBytes(StandardCharsets.UTF_8).length > 72) {
            throw ApiException.invalidField("password", FieldErrorCode.TOO_LONG);
        }
        String email = normalizeEmail(request.email());
        List<LoginRecord> users = jdbcTemplate.query("""
                SELECT id, password_hash, email_verified
                FROM users WHERE email_normalized = ?
                """,
                (resultSet, rowNumber) -> new LoginRecord(
                        resultSet.getObject("id", UUID.class),
                        resultSet.getString("password_hash"),
                        resultSet.getBoolean("email_verified")),
                email);
        LoginRecord user = users.stream().findFirst().orElse(null);
        if (user == null) {
            // Same work as a wrong password, so the response time does not tell whether the email has an account.
            passwordEncoder.matches(request.password(), unknownAccountHash);
            throw new ApiException(HttpStatus.UNAUTHORIZED, ErrorCode.INVALID_CREDENTIALS, "Invalid credentials");
        }
        if (!passwordEncoder.matches(request.password(), user.passwordHash())) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, ErrorCode.INVALID_CREDENTIALS, "Invalid credentials");
        }
        if (!user.emailVerified()) {
            throw new ApiException(HttpStatus.FORBIDDEN, ErrorCode.EMAIL_NOT_VERIFIED, "Email verification is required");
        }
        return createSession(user.userId());
    }

    @Transactional
    public TokenResponse refresh(String refreshToken) {
        String refreshHash = TokenHasher.hash(refreshToken);
        List<RefreshRecord> sessions = jdbcTemplate.query("""
                SELECT id, user_id, refresh_expires_at, revoked_at
                FROM user_sessions WHERE refresh_token_hash = ?
                """,
                (resultSet, rowNumber) -> new RefreshRecord(
                        resultSet.getObject("id", UUID.class),
                        resultSet.getObject("user_id", UUID.class),
                        resultSet.getTimestamp("refresh_expires_at").toInstant(),
                        resultSet.getTimestamp("revoked_at") == null
                                ? null : resultSet.getTimestamp("revoked_at").toInstant()),
                refreshHash);
        RefreshRecord session = sessions.stream().findFirst()
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, ErrorCode.UNAUTHENTICATED, "Invalid refresh token"));
        Instant now = clock.instant();
        if (session.revokedAt() != null || !session.refreshExpiresAt().isAfter(now)) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, ErrorCode.UNAUTHENTICATED, "Invalid or expired refresh token");
        }

        TokenPair pair = createTokenPair();
        int updated = jdbcTemplate.update("""
                UPDATE user_sessions
                SET access_token_hash = ?, refresh_token_hash = ?, access_expires_at = ?,
                    refresh_expires_at = ?, last_used_at = ?
                WHERE id = ? AND refresh_token_hash = ? AND revoked_at IS NULL
                """,
                TokenHasher.hash(pair.accessToken()),
                TokenHasher.hash(pair.refreshToken()),
                Timestamp.from(pair.accessExpiresAt()),
                Timestamp.from(pair.refreshExpiresAt()),
                Timestamp.from(now),
                session.id(),
                refreshHash);
        if (updated != 1) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, ErrorCode.UNAUTHENTICATED, "Refresh token has already been used");
        }
        return pair.toResponse(session.id());
    }

    @Transactional
    public Optional<AuthPrincipal> authenticateAccessToken(String accessToken) {
        if (accessToken == null || accessToken.isBlank() || accessToken.length() > 200) {
            return Optional.empty();
        }
        List<AuthPrincipal> principals = jdbcTemplate.query("""
                SELECT id, user_id FROM user_sessions
                WHERE access_token_hash = ? AND revoked_at IS NULL AND access_expires_at > ?
                """,
                (resultSet, rowNumber) -> new AuthPrincipal(
                        resultSet.getObject("user_id", UUID.class),
                        resultSet.getObject("id", UUID.class)),
                TokenHasher.hash(accessToken),
                Timestamp.from(clock.instant()));
        Optional<AuthPrincipal> principal = principals.stream().findFirst();
        principal.ifPresent(current -> {
            Instant now = clock.instant();
            jdbcTemplate.update("""
                    UPDATE user_sessions SET last_used_at = ?
                    WHERE id = ? AND revoked_at IS NULL AND last_used_at < ?
                    """,
                    Timestamp.from(now),
                    current.sessionId(),
                    Timestamp.from(now.minus(5, ChronoUnit.MINUTES)));
        });
        return principal;
    }

    @Transactional
    public void logout(AuthPrincipal principal) {
        jdbcTemplate.update("""
                UPDATE user_sessions SET revoked_at = ?
                WHERE id = ? AND user_id = ? AND revoked_at IS NULL
                """,
                Timestamp.from(clock.instant()), principal.sessionId(), principal.userId());
    }

    @Transactional(readOnly = true)
    public List<UserSessionResponse> listSessions(UUID userId, UUID currentSessionId) {
        return jdbcTemplate.query("""
                SELECT id, created_at, last_used_at, access_expires_at
                FROM user_sessions WHERE user_id = ? AND revoked_at IS NULL
                ORDER BY created_at DESC
                """,
                (resultSet, rowNumber) -> new UserSessionResponse(
                        resultSet.getObject("id", UUID.class),
                        resultSet.getTimestamp("created_at").toInstant(),
                        resultSet.getTimestamp("last_used_at").toInstant(),
                        resultSet.getTimestamp("access_expires_at").toInstant(),
                        resultSet.getObject("id", UUID.class).equals(currentSessionId)),
                userId);
    }

    @Transactional
    public void revokeSession(UUID userId, UUID sessionId) {
        int updated = jdbcTemplate.update("""
                UPDATE user_sessions SET revoked_at = ?
                WHERE id = ? AND user_id = ? AND revoked_at IS NULL
                """,
                Timestamp.from(clock.instant()), sessionId, userId);
        if (updated == 0) {
            throw new ApiException(HttpStatus.NOT_FOUND, ErrorCode.NOT_FOUND, "Session not found");
        }
    }

    private TokenResponse createSession(UUID userId) {
        Instant now = clock.instant();
        UUID sessionId = UUID.randomUUID();
        TokenPair pair = createTokenPair();
        jdbcTemplate.update("""
                INSERT INTO user_sessions
                    (id, user_id, access_token_hash, refresh_token_hash, access_expires_at,
                     refresh_expires_at, created_at, last_used_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                sessionId,
                userId,
                TokenHasher.hash(pair.accessToken()),
                TokenHasher.hash(pair.refreshToken()),
                Timestamp.from(pair.accessExpiresAt()),
                Timestamp.from(pair.refreshExpiresAt()),
                Timestamp.from(now),
                Timestamp.from(now));
        return pair.toResponse(sessionId);
    }

    private TokenPair createTokenPair() {
        Instant now = clock.instant();
        return new TokenPair(
                newOpaqueToken(),
                newOpaqueToken(),
                now.plus(accessTokenMinutes, ChronoUnit.MINUTES),
                now.plus(refreshTokenDays, ChronoUnit.DAYS));
    }

    private static String newOpaqueToken() {
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    private static String newVerificationCode() {
        return String.format(Locale.ROOT, "%06d", RANDOM.nextInt(1_000_000));
    }

    /** The form an email address is stored and looked up in (also the key of the per-account sign-in limit). */
    static String normalizeEmail(String email) {
        return email.trim().toLowerCase(Locale.ROOT);
    }

    private boolean exists(String sql, Object argument) {
        Integer count = jdbcTemplate.queryForObject(sql, Integer.class, argument);
        return count != null && count > 0;
    }

    private record ResendRecord(UUID userId, String email, boolean emailVerified, Instant expiresAt) {
    }

    private record VerificationRecord(UUID userId, boolean emailVerified, String codeHash, Instant expiresAt) {
    }

    private record LoginRecord(UUID userId, String passwordHash, boolean emailVerified) {
    }

    private record PasswordResetRequestRecord(
            UUID userId,
            String email,
            boolean emailVerified,
            Instant lastRequestedAt) {
    }

    private record PasswordResetRecord(UUID userId, String codeHash, Instant expiresAt, int attempts) {
    }

    private record RefreshRecord(UUID id, UUID userId, Instant refreshExpiresAt, Instant revokedAt) {
    }

    private record TokenPair(
            String accessToken,
            String refreshToken,
            Instant accessExpiresAt,
            Instant refreshExpiresAt) {
        private TokenResponse toResponse(UUID sessionId) {
            return new TokenResponse(sessionId, accessToken, refreshToken, accessExpiresAt, refreshExpiresAt);
        }
    }
}
