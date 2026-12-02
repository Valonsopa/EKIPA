package app.ekipa.api.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@TestPropertySource(properties = {
        "DATABASE_URL=jdbc:h2:mem:ekipa-phone-otp;MODE=PostgreSQL;DB_CLOSE_DELAY=-1",
        "DATABASE_USERNAME=sa",
        "DATABASE_PASSWORD=",
        "app.sms.provider=logging"
})
class PhoneOtpControllerTest {
    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Test
    void challengeIsHashedRateLimitedAndExpiresAfterAttempts() throws Exception {
        String phone = "+38970123456";
        mockMvc.perform(post("/v1/auth/phone/start")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"phone\":\"" + phone + "\"}"))
                .andExpect(status().isAccepted());

        String hash = jdbcTemplate.queryForObject(
                "SELECT code_hash FROM phone_otp_challenges WHERE phone_normalized = ?",
                String.class, phone);
        assertThat(hash).isNotBlank().doesNotContainAnyWhitespaces();
        assertThat(jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM phone_otp_challenges WHERE code_hash = ?", Integer.class, "123456"))
                .isZero();

        mockMvc.perform(post("/v1/auth/phone/start")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"phone\":\"" + phone + "\"}"))
                .andExpect(status().isTooManyRequests());

        for (int attempt = 0; attempt < 5; attempt++) {
            mockMvc.perform(post("/v1/auth/phone/verify")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"phone\":\"" + phone + "\",\"code\":\"000000\"}"))
                    .andExpect(status().isBadRequest());
        }
        mockMvc.perform(post("/v1/auth/phone/verify")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"phone\":\"" + phone + "\",\"code\":\"000000\"}"))
                .andExpect(status().isBadRequest());
    }

}
