package app.ekipa.api.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;

/** No app.sms.provider is set here, so phone sign-in must be switched off. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@TestPropertySource(properties = {
        "DATABASE_URL=jdbc:h2:mem:ekipa-phone-disabled;MODE=PostgreSQL;DB_CLOSE_DELAY=-1",
        "DATABASE_USERNAME=sa",
        "DATABASE_PASSWORD="
})
class PhoneOtpDisabledByDefaultTest {
    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private SmsSender smsSender;

    @Test
    void phoneStartReturnsServiceUnavailableAndStoresNothing() throws Exception {
        assertThat(smsSender).isInstanceOf(DisabledSmsSender.class);

        mockMvc.perform(post("/v1/auth/phone/start")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"phone\":\"+38970123456\"}"))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.code").value("SMS_NOT_CONFIGURED"));

        assertThat(jdbcTemplate.queryForObject("SELECT COUNT(*) FROM phone_otp_challenges", Integer.class))
                .isZero();
    }
}
