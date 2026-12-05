package app.ekipa.api.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import app.ekipa.api.ratelimit.AuthRateLimiter;
import app.ekipa.api.ratelimit.RateLimitRule;
import app.ekipa.api.support.MutableClock;
import java.time.Duration;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * T08 security: the production profile with its real (application.yml) rate limits, secure headers and CORS rules.
 * The only test settings are the H2 database, a strong database password (production refuses to start without one)
 * and the logging SMS provider so that phone codes can be requested. A fixed clock keeps every request inside one
 * rate-limit window.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("prod")
@TestPropertySource(properties = {
        "DATABASE_URL=jdbc:h2:mem:ekipa-prod-security;MODE=PostgreSQL;DB_CLOSE_DELAY=-1",
        "DATABASE_USERNAME=sa",
        "DATABASE_PASSWORD=prod-security-test-database-password",
        "app.sms.provider=logging"
})
class ProductionSecurityTest {
    /** The start of a 1-hour (and so also a 15-minute) window, so no test crosses a window boundary. */
    static final Instant START = Instant.parse("2026-12-01T10:00:00Z");

    @TestConfiguration
    static class FixedClock {
        @Bean
        @Primary
        MutableClock testClock() {
            return new MutableClock(START);
        }
    }

    @Autowired private MockMvc mockMvc;
    @Autowired private JdbcTemplate jdbcTemplate;
    @Autowired private MutableClock clock;
    @Autowired private PasswordEncoder passwordEncoder;
    @Autowired private AuthRateLimiter rateLimiter;
    @Autowired private PlatformTransactionManager transactionManager;

    @BeforeEach
    void reset() {
        jdbcTemplate.update("DELETE FROM auth_rate_limits");
        jdbcTemplate.update("DELETE FROM phone_otp_challenges");
        clock.set(START);
    }

    private static MockHttpServletRequestBuilder from(MockHttpServletRequestBuilder request, String clientAddress) {
        return request.with(mock -> {
            mock.setRemoteAddr(clientAddress);
            return mock;
        });
    }

    private ResultActions login(String email, String clientAddress) throws Exception {
        return mockMvc.perform(from(post("/v1/auth/login"), clientAddress)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"%s\",\"password\":\"Wrong-password-2026\"}".formatted(email)));
    }

    private ResultActions startCode(String phone, String clientAddress) throws Exception {
        return mockMvc.perform(from(post("/v1/auth/phone/start"), clientAddress)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"phone\":\"%s\"}".formatted(phone)));
    }

    private ResultActions verifyCode(String phone, String clientAddress) throws Exception {
        return mockMvc.perform(from(post("/v1/auth/phone/verify"), clientAddress)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"phone\":\"%s\",\"code\":\"000000\"}".formatted(phone)));
    }

    private static void assertLimited(ResultActions result, long maxRetryAfterSeconds) throws Exception {
        result.andExpect(status().isTooManyRequests())
                .andExpect(jsonPath("$.code").value("TOO_MANY_ATTEMPTS"));
        long retryAfter = Long.parseLong(result.andReturn().getResponse().getHeader("Retry-After"));
        assertThat(retryAfter).isBetween(1L, maxRetryAfterSeconds);
    }

    // ---- Sign-in -------------------------------------------------------------------------------------------

    @Test
    void signInIsLimitedPerAccountEvenAcrossClientAddresses() throws Exception {
        String email = "target-account@ekipa.test";
        for (int attempt = 1; attempt <= 10; attempt++) {
            login(email, "198.51.100." + attempt).andExpect(status().isUnauthorized());
        }
        assertLimited(login(email, "198.51.100.200"), Duration.ofMinutes(15).toSeconds());
        // Another account from the same address is not affected.
        login("someone-else@ekipa.test", "198.51.100.200").andExpect(status().isUnauthorized());

        // The limit is per 15-minute window.
        clock.advance(Duration.ofMinutes(15));
        login(email, "198.51.100.201").andExpect(status().isUnauthorized());
    }

    @Test
    void signInIsLimitedPerClientAddress() throws Exception {
        for (int attempt = 1; attempt <= 30; attempt++) {
            login("guess-" + attempt + "@ekipa.test", "203.0.113.7").andExpect(status().isUnauthorized());
        }
        assertLimited(login("guess-31@ekipa.test", "203.0.113.7"), Duration.ofMinutes(15).toSeconds());
        login("guess-31@ekipa.test", "203.0.113.8").andExpect(status().isUnauthorized());
    }

    @Test
    void aCorrectPasswordStillSignsInWhileAttemptsAreLeft() throws Exception {
        String email = "real-player@ekipa.test";
        jdbcTemplate.update("""
                INSERT INTO users (id, email, email_normalized, password_hash, email_verified, created_at)
                VALUES (?, ?, ?, ?, TRUE, ?)
                """, UUID.randomUUID(), email, email, passwordEncoder.encode("Right-password-2026"),
                Timestamp.from(START));
        for (int attempt = 1; attempt <= 9; attempt++) {
            login(email, "192.0.2.10").andExpect(status().isUnauthorized());
        }
        mockMvc.perform(from(post("/v1/auth/login"), "192.0.2.10")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"%s\",\"password\":\"Right-password-2026\"}".formatted(email)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.accessToken").isNotEmpty());
        // Each attempt counted once for the address and once for the account.
        assertThat(jdbcTemplate.queryForObject("SELECT SUM(request_count) FROM auth_rate_limits", Integer.class))
                .isEqualTo(20);
        assertLimited(login(email, "192.0.2.11"), Duration.ofMinutes(15).toSeconds());
    }

    // ---- One-time phone codes ------------------------------------------------------------------------------

    @Test
    void phoneCodesAreLimitedPerPhoneBeyondTheResendCooldown() throws Exception {
        String phone = "+38970111222";
        for (int request = 1; request <= 5; request++) {
            startCode(phone, "198.51.100.20").andExpect(status().isAccepted());
            clock.advance(Duration.ofSeconds(61)); // past the one-minute resend cooldown
        }
        assertLimited(startCode(phone, "198.51.100.21"), Duration.ofHours(1).toSeconds());
        startCode("+38970111223", "198.51.100.21").andExpect(status().isAccepted());
    }

    @Test
    void phoneCodesAreLimitedPerClientAddress() throws Exception {
        for (int phone = 0; phone < 10; phone++) {
            startCode("+3897020000" + phone, "203.0.113.20").andExpect(status().isAccepted());
        }
        assertLimited(startCode("+38970300000", "203.0.113.20"), Duration.ofHours(1).toSeconds());
        startCode("+38970300000", "203.0.113.21").andExpect(status().isAccepted());
    }

    @Test
    void codeGuessesAreLimitedPerPhone() throws Exception {
        String phone = "+38970444555";
        for (int guess = 1; guess <= 10; guess++) {
            verifyCode(phone, "198.51.100." + (30 + guess))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("PHONE_CODE_INVALID"));
        }
        assertLimited(verifyCode(phone, "198.51.100.99"), Duration.ofHours(1).toSeconds());
    }

    @Test
    void codeGuessesAreLimitedPerClientAddress() throws Exception {
        for (int guess = 0; guess < 30; guess++) {
            verifyCode("+389705%05d".formatted(guess), "203.0.113.40").andExpect(status().isBadRequest());
        }
        assertLimited(verifyCode("+38970599999", "203.0.113.40"), Duration.ofMinutes(15).toSeconds());
        verifyCode("+38970599999", "203.0.113.41").andExpect(status().isBadRequest());
    }

    @Test
    void registrationAndPasswordRecoveryAreLimitedPerClientAddress() throws Exception {
        for (int request = 0; request < 30; request++) {
            mockMvc.perform(from(post("/v1/auth/reset-password"), "203.0.113.60")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {"email":"reset-%d@ekipa.test","code":"000000","newPassword":"Another-password-2026"}
                                    """.formatted(request)))
                    .andExpect(status().isBadRequest());
        }
        assertLimited(mockMvc.perform(from(post("/v1/auth/reset-password"), "203.0.113.60")
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"email":"reset-x@ekipa.test","code":"000000","newPassword":"Another-password-2026"}
                        """)), Duration.ofMinutes(15).toSeconds());
    }

    @Test
    void resetCodeGuessesAreLimitedPerAccountEvenAcrossClientAddresses() throws Exception {
        // Every forgot-password request gives a new code five fresh guesses, so the guesses on one account are
        // capped per hour however many addresses they come from.
        for (int guess = 0; guess < 10; guess++) {
            mockMvc.perform(from(post("/v1/auth/reset-password"), "203.0.113." + (100 + guess))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {"email":"Victim@ekipa.test","code":"000000","newPassword":"Another-password-2026"}
                                    """))
                    .andExpect(status().isBadRequest());
        }
        assertLimited(mockMvc.perform(from(post("/v1/auth/reset-password"), "203.0.113.200")
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"email":"VICTIM@ekipa.test","code":"000000","newPassword":"Another-password-2026"}
                        """)), Duration.ofHours(1).toSeconds());
        // Another account is not affected.
        mockMvc.perform(from(post("/v1/auth/reset-password"), "203.0.113.201")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"email":"bystander@ekipa.test","code":"000000","newPassword":"Another-password-2026"}
                                """))
                .andExpect(status().isBadRequest());
    }

    @Test
    void theCountersHoldNoEmailPhoneOrAddress() throws Exception {
        login("private-person@ekipa.test", "192.0.2.77").andExpect(status().isUnauthorized());
        startCode("+38970777888", "192.0.2.77").andExpect(status().isAccepted());
        List<Map<String, Object>> rows = jdbcTemplate.queryForList("SELECT rule, key_hash FROM auth_rate_limits");
        assertThat(rows).hasSize(4);
        for (Map<String, Object> row : rows) {
            String keyHash = (String) row.get("key_hash");
            assertThat(keyHash).matches("[0-9a-f]{64}");
        }
        assertThat(rows.toString()).doesNotContain("private-person", "38970777888", "192.0.2.77");
    }

    /**
     * Counting inside the request's transaction would hold a second database connection per sign-in or code check,
     * so a burst of them could exhaust the pool and stop the whole API. The limiter refuses, and the controller
     * counts before any transaction starts (every test above goes through that path).
     */
    @Test
    void countsAreNeverTakenInsideATransaction() {
        assertThatThrownBy(() -> new TransactionTemplate(transactionManager).executeWithoutResult(
                status -> rateLimiter.consume(RateLimitRule.LOGIN_PER_IP, "192.0.2.150")))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("before the request's transaction");
        assertThat(jdbcTemplate.queryForObject("SELECT COUNT(*) FROM auth_rate_limits", Integer.class)).isZero();
    }

    // ---- Secure headers ------------------------------------------------------------------------------------

    private static void assertSecureHeaders(ResultActions result) throws Exception {
        result.andExpect(header().string("Content-Security-Policy",
                        "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"))
                .andExpect(header().string("X-Content-Type-Options", "nosniff"))
                .andExpect(header().string("X-Frame-Options", "DENY"))
                .andExpect(header().string("Referrer-Policy", "no-referrer"))
                .andExpect(header().string("Cross-Origin-Resource-Policy", "same-origin"))
                .andExpect(header().string("Cache-Control", containsString("no-store")));
    }

    @Test
    void everyResponseCarriesTheSecureHeaders() throws Exception {
        assertSecureHeaders(mockMvc.perform(get("/actuator/health")).andExpect(status().isOk()));
        assertSecureHeaders(mockMvc.perform(get("/v1/me")).andExpect(status().isUnauthorized()));
        assertSecureHeaders(login("headers@ekipa.test", "192.0.2.90").andExpect(status().isUnauthorized()));
    }

    @Test
    void httpsResponsesTellBrowsersToStayOnHttpsForAYear() throws Exception {
        mockMvc.perform(get("/actuator/health").secure(true))
                .andExpect(header().string("Strict-Transport-Security", "max-age=31536000 ; includeSubDomains"));
        // Never on plain http (a browser would ignore it, and it must not pin a development address).
        mockMvc.perform(get("/actuator/health"))
                .andExpect(header().doesNotExist("Strict-Transport-Security"));
    }

    @Test
    void errorsDoNotLeakStackTracesOrServerDetails() throws Exception {
        mockMvc.perform(post("/v1/auth/login").contentType(MediaType.APPLICATION_JSON).content("{not json"))
                .andExpect(status().isBadRequest())
                .andExpect(header().doesNotExist("Server"))
                .andExpect(result -> assertThat(result.getResponse().getContentAsString())
                        .doesNotContain("Exception", "at app.ekipa", "trace"));
    }

    // ---- CORS ----------------------------------------------------------------------------------------------

    @Test
    void withoutConfiguredOriginsEveryCrossOriginBrowserRequestIsRefused() throws Exception {
        mockMvc.perform(options("/v1/auth/login")
                        .header("Origin", "https://attacker.example")
                        .header("Access-Control-Request-Method", "POST"))
                .andExpect(status().isForbidden())
                .andExpect(header().doesNotExist("Access-Control-Allow-Origin"));
        mockMvc.perform(post("/v1/auth/login")
                        .header("Origin", "https://attacker.example")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"cors@ekipa.test\",\"password\":\"Wrong-password-2026\"}"))
                .andExpect(status().isForbidden())
                .andExpect(header().doesNotExist("Access-Control-Allow-Origin"));
        // The phone app and the admin site's server send no Origin header and are not affected.
        login("cors@ekipa.test", "192.0.2.91").andExpect(status().isUnauthorized());
    }
}
