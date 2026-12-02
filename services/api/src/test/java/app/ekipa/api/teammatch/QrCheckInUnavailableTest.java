package app.ekipa.api.teammatch;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import app.ekipa.api.support.TestApi;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;

/** Without APP_CHECKIN_TOKEN_SECRET (and outside dev/test) QR check-in fails closed with 503. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@TestPropertySource(properties = {"app.check-in.allow-ephemeral-secret=false", "app.check-in.token-secret="})
class QrCheckInUnavailableTest {
    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private JdbcTemplate jdbcTemplate;
    @Autowired private CheckInTokenSigner signer;

    @Test
    void qrCheckInAnswers503WithAStableCodeWhenNoSecretIsConfigured() throws Exception {
        assertThat(signer.isAvailable()).isFalse();
        TestApi.User player = new TestApi(mockMvc, objectMapper, jdbcTemplate).verifiedUser("qr_off");
        UUID anyMatch = UUID.randomUUID();
        mockMvc.perform(post("/v1/team-matches/{id}/check-in-token", anyMatch)
                        .header("Authorization", player.bearer()))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.code").value("CHECK_IN_UNAVAILABLE"));
        mockMvc.perform(post("/v1/team-matches/{id}/check-in/qr", anyMatch)
                        .header("Authorization", player.bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"token\":\"ekc1.abc.def\"}"))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.code").value("CHECK_IN_UNAVAILABLE"));
    }
}
