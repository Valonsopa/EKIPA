package app.ekipa.api.identity;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.HexFormat;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.core.env.Environment;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;

/**
 * AC-23: in the production profile, with no extra settings, identity verification is switched off and its
 * endpoints answer a clear "not available". Steam linking and FACEIT are unavailable too until configured.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("prod")
@TestPropertySource(properties = {
        "DATABASE_URL=jdbc:h2:mem:ekipa-prod-identity;MODE=PostgreSQL;DB_CLOSE_DELAY=-1",
        "DATABASE_USERNAME=sa",
        // The prod profile refuses to start without a real database password (ProductionSecretsCheck, T08).
        "DATABASE_PASSWORD=prod-profile-test-database-password"
})
class IdentityVerificationProductionProfileTest {
    @Autowired private MockMvc mockMvc;
    @Autowired private JdbcTemplate jdbcTemplate;
    @Autowired private IdentityVerificationService identityVerificationService;
    @Autowired private Environment environment;

    @Test
    void identityVerificationIsOffByDefaultAndSaysSo() throws Exception {
        assertThat(environment.getActiveProfiles()).containsExactly("prod");
        assertThat(identityVerificationService.isEnabled()).isFalse();
        assertThat(identityVerificationService.isAvailable()).isFalse();
        String bearer = "Bearer " + signedInUser();

        mockMvc.perform(get("/v1/me/identity-verification").header("Authorization", bearer))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.code").value("IDENTITY_VERIFICATION_UNAVAILABLE"));
        mockMvc.perform(post("/v1/me/identity-verification").header("Authorization", bearer))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.code").value("IDENTITY_VERIFICATION_UNAVAILABLE"));
        mockMvc.perform(get("/v1/me/identity-verification")).andExpect(status().isUnauthorized());

        mockMvc.perform(post("/v1/me/steam/link").header("Authorization", bearer))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.code").value("STEAM_UNAVAILABLE"));
        mockMvc.perform(get("/v1/me/faceit").header("Authorization", bearer))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("UNAVAILABLE"))
                .andExpect(jsonPath("$.reason").value("NOT_CONFIGURED"))
                .andExpect(jsonPath("$.stats").doesNotExist());
    }

    /**
     * Email is switched off in production, so the user is created directly with a session, and the
     * returned access token is used as a normal bearer token.
     */
    private String signedInUser() throws Exception {
        UUID userId = UUID.randomUUID();
        jdbcTemplate.update("""
                INSERT INTO users (id, email, email_normalized, password_hash, email_verified)
                VALUES (?, 'prod-identity@example.test', 'prod-identity@example.test', 'not-a-real-hash', TRUE)
                """, userId);
        String accessToken = UUID.randomUUID().toString() + UUID.randomUUID();
        Instant now = Instant.now();
        jdbcTemplate.update("""
                INSERT INTO user_sessions (id, user_id, access_token_hash, refresh_token_hash,
                                           access_expires_at, refresh_expires_at)
                VALUES (?, ?, ?, ?, ?, ?)
                """, UUID.randomUUID(), userId, sha256(accessToken), sha256("refresh-" + accessToken),
                Timestamp.from(now.plus(15, ChronoUnit.MINUTES)), Timestamp.from(now.plus(1, ChronoUnit.DAYS)));
        return accessToken;
    }

    private static String sha256(String value) throws Exception {
        return HexFormat.of().formatHex(
                MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8)));
    }
}
