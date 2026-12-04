package app.ekipa.api.auth;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import app.ekipa.api.support.TestApi;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

/** Sign-in, registration and verification answer with codes; a new verification code can be requested. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class EmailVerificationCodesTest {
    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private JdbcTemplate jdbcTemplate;

    private ResultActions postJson(String path, String body) throws Exception {
        return mockMvc.perform(post(path).contentType(MediaType.APPLICATION_JSON).content(body));
    }

    private String register(String username) throws Exception {
        String email = username + "@example.test";
        postJson("/v1/auth/register", """
                {"email":"%s","password":"%s","username":"%s","displayName":"%s","locale":"sq","ageConfirmed":true}
                """.formatted(email, TestApi.PASSWORD, username, username))
                .andExpect(status().isCreated());
        return email;
    }

    private static String uniqueUsername(String prefix) {
        return prefix + "_" + UUID.randomUUID().toString().substring(0, 8);
    }

    @Test
    void unverifiedSignInWrongPasswordAndTakenNamesHaveCodes() throws Exception {
        String username = uniqueUsername("unverified");
        String email = register(username);
        postJson("/v1/auth/login", "{\"email\":\"%s\",\"password\":\"%s\"}".formatted(email, TestApi.PASSWORD))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("EMAIL_NOT_VERIFIED"));
        postJson("/v1/auth/login", "{\"email\":\"%s\",\"password\":\"Wrong-password-123\"}".formatted(email))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("INVALID_CREDENTIALS"));
        postJson("/v1/auth/login", "{\"email\":\"nobody-%s@example.test\",\"password\":\"x\"}"
                        .formatted(UUID.randomUUID()))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("INVALID_CREDENTIALS"));

        postJson("/v1/auth/register", """
                {"email":"%s","password":"%s","username":"%s","displayName":"x","locale":"sq","ageConfirmed":true}
                """.formatted(email.toUpperCase(), TestApi.PASSWORD, uniqueUsername("other")))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("EMAIL_TAKEN"));
        postJson("/v1/auth/register", """
                {"email":"%s","password":"%s","username":"%s","displayName":"x","locale":"sq","ageConfirmed":true}
                """.formatted(uniqueUsername("free") + "@example.test", TestApi.PASSWORD, username.toUpperCase()))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("USERNAME_TAKEN"));
        postJson("/v1/auth/verify-email", "{\"email\":\"%s\",\"code\":\"000000\"}".formatted(email))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VERIFICATION_CODE_INVALID"));
    }

    @Test
    void resendVerificationSendsANewCodeThatVerifiesTheAccount() throws Exception {
        String email = register(uniqueUsername("resend"));
        // The code sent at registration is less than a minute old: no new code yet, same answer.
        postJson("/v1/auth/resend-verification", "{\"email\":\"%s\"}".formatted(email))
                .andExpect(status().isAccepted())
                .andExpect(jsonPath("$.accepted").value(true))
                .andExpect(jsonPath("$.debugVerificationCode").doesNotExist());

        jdbcTemplate.update("""
                UPDATE users SET verification_expires_at = verification_expires_at - INTERVAL '2' MINUTE
                WHERE email_normalized = ?
                """, email);
        JsonNode resent = objectMapper.readTree(postJson("/v1/auth/resend-verification",
                        "{\"email\":\"%s\"}".formatted(email))
                .andExpect(status().isAccepted())
                .andReturn().getResponse().getContentAsString());
        String code = resent.get("debugVerificationCode").asText();
        postJson("/v1/auth/verify-email", "{\"email\":\"%s\",\"code\":\"%s\"}".formatted(email, code))
                .andExpect(status().isOk());
        postJson("/v1/auth/login", "{\"email\":\"%s\",\"password\":\"%s\"}".formatted(email, TestApi.PASSWORD))
                .andExpect(status().isOk());

        // Verified and unknown addresses get the same answer, without a code.
        postJson("/v1/auth/resend-verification", "{\"email\":\"%s\"}".formatted(email))
                .andExpect(status().isAccepted())
                .andExpect(jsonPath("$.accepted").value(true))
                .andExpect(jsonPath("$.debugVerificationCode").doesNotExist());
        postJson("/v1/auth/resend-verification", "{\"email\":\"nobody-%s@example.test\"}"
                        .formatted(UUID.randomUUID()))
                .andExpect(status().isAccepted())
                .andExpect(jsonPath("$.accepted").value(true))
                .andExpect(jsonPath("$.debugVerificationCode").doesNotExist());
        postJson("/v1/auth/resend-verification", "{\"email\":\"not-an-email\"}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("email"));
    }
}
