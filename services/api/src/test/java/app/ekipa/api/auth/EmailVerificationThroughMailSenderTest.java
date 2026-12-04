package app.ekipa.api.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.web.servlet.MockMvc;

/**
 * Production wiring with the logging mail provider: registration and password reset codes go
 * through the configured {@link MailSender}, and are never returned in the response.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("prod")
@TestPropertySource(properties = {
        "DATABASE_URL=jdbc:h2:mem:ekipa-mail-flow;MODE=PostgreSQL;DB_CLOSE_DELAY=-1",
        "DATABASE_USERNAME=sa",
        // The prod profile refuses to start without a real database password (ProductionSecretsCheck, T08).
        "DATABASE_PASSWORD=prod-profile-test-database-password",
        "app.mail.provider=logging"
})
class EmailVerificationThroughMailSenderTest {
    private static final String EMAIL = "mail-flow@example.test";
    private static final String PASSWORD = "Secure-test-password-2026";

    @Autowired
    private MockMvc mockMvc;

    @MockitoSpyBean
    private LoggingMailSender mailSender;

    @Autowired
    private MailSender configuredMailSender;

    @Test
    void registrationAndResetCodesAreSentThroughTheMailSender() throws Exception {
        assertThat(configuredMailSender).isSameAs(mailSender);

        mockMvc.perform(post("/v1/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "email":"%s",
                                  "password":"%s",
                                  "username":"mailflow",
                                  "displayName":"Mail Flow",
                                  "locale":"mk",
                                  "ageConfirmed":true
                                }
                                """.formatted(EMAIL, PASSWORD)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.debugVerificationCode").doesNotExist());

        ArgumentCaptor<String> codes = ArgumentCaptor.forClass(String.class);
        verify(mailSender).sendVerificationCode(eq(EMAIL), codes.capture());
        String verificationCode = codes.getValue();
        assertThat(verificationCode).matches("[0-9]{6}");

        mockMvc.perform(post("/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"%s\",\"password\":\"%s\"}".formatted(EMAIL, PASSWORD)))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/v1/auth/verify-email")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"%s\",\"code\":\"%s\"}".formatted(EMAIL, verificationCode)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.verified").value(true));

        mockMvc.perform(post("/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"%s\",\"password\":\"%s\"}".formatted(EMAIL, PASSWORD)))
                .andExpect(status().isOk());

        mockMvc.perform(post("/v1/auth/forgot-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"%s\"}".formatted(EMAIL)))
                .andExpect(status().isAccepted())
                .andExpect(jsonPath("$.debugVerificationCode").doesNotExist());

        verify(mailSender, times(2)).sendVerificationCode(eq(EMAIL), codes.capture());
        String resetCode = codes.getAllValues().getLast();
        assertThat(resetCode).matches("[0-9]{6}");

        String newPassword = "Another-secure-password-2026";
        mockMvc.perform(post("/v1/auth/reset-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"%s\",\"code\":\"%s\",\"newPassword\":\"%s\"}"
                                .formatted(EMAIL, resetCode, newPassword)))
                .andExpect(status().isNoContent());

        mockMvc.perform(post("/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"%s\",\"password\":\"%s\"}".formatted(EMAIL, newPassword)))
                .andExpect(status().isOk());
    }
}
