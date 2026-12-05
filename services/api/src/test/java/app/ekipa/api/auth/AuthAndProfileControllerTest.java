package app.ekipa.api.auth;

import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class AuthAndProfileControllerTest {
    private static final String PASSWORD = "Secure-test-password-2026";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Test
    void registrationRequiresEmailVerificationAndProtectsProfileData() throws Exception {
        RegistrationResponse registration = register();

        mockMvc.perform(post("/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(new LoginRequest(email(registration), PASSWORD))))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/v1/auth/verify-email")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(new VerifyEmailRequest(email(registration), registration.debugVerificationCode()))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.verified").value(true));

        TokenResponse tokens = login(registration);
        mockMvc.perform(get("/v1/me/profile").header("Authorization", bearer(tokens)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.username").value(username(registration)))
                .andExpect(jsonPath("$.emailVerified").value(true))
                .andExpect(jsonPath("$.email").doesNotExist());

        mockMvc.perform(put("/v1/me/activities")
                        .header("Authorization", bearer(tokens))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"activitySlugs\":[\"football\",\"counter-strike-2\"]}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.activitySlugs", hasSize(2)));

        mockMvc.perform(patch("/v1/me/profile")
                        .header("Authorization", bearer(tokens))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"displayName\":\"Updated name\",\"city\":\"Shkup\",\"locale\":\"mk\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.displayName").value("Updated name"))
                .andExpect(jsonPath("$.city").value("Shkup"))
                .andExpect(jsonPath("$.locale").value("mk"));

        mockMvc.perform(get("/v1/me/sessions").header("Authorization", bearer(tokens)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].current").value(true));

        mockMvc.perform(post("/v1/auth/logout").header("Authorization", bearer(tokens)))
                .andExpect(status().isNoContent());
        mockMvc.perform(get("/v1/me/profile").header("Authorization", bearer(tokens)))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(post("/v1/auth/refresh")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(new RefreshRequest(tokens.refreshToken()))))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void refreshRotatesTokensAndRejectsReuse() throws Exception {
        RegistrationResponse registration = createVerifiedUser();
        TokenResponse original = login(registration);

        MvcResult refreshResult = mockMvc.perform(post("/v1/auth/refresh")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(new RefreshRequest(original.refreshToken()))))
                .andExpect(status().isOk())
                .andReturn();
        TokenResponse rotated = objectMapper.readValue(
                refreshResult.getResponse().getContentAsString(), TokenResponse.class);

        mockMvc.perform(get("/v1/me/profile").header("Authorization", bearer(original)))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(post("/v1/auth/refresh")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(new RefreshRequest(original.refreshToken()))))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(get("/v1/me/profile").header("Authorization", bearer(rotated)))
                .andExpect(status().isOk());
    }

    @Test
    void oneSessionCanRevokeAnotherSessionForTheSameUser() throws Exception {
        RegistrationResponse registration = createVerifiedUser();
        TokenResponse current = login(registration);
        TokenResponse otherDevice = login(registration);

        mockMvc.perform(get("/v1/me/sessions").header("Authorization", bearer(current)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(2)));
        mockMvc.perform(delete("/v1/me/sessions/{sessionId}", otherDevice.sessionId())
                        .header("Authorization", bearer(current)))
                .andExpect(status().isNoContent());
        mockMvc.perform(get("/v1/me/profile").header("Authorization", bearer(otherDevice)))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(get("/v1/me/sessions").header("Authorization", bearer(current)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)));
    }

    @Test
    void rejectsProtectedProfileFieldsAndCaseInsensitiveDuplicateNames() throws Exception {
        RegistrationResponse registration = createVerifiedUser();
        TokenResponse tokens = login(registration);

        mockMvc.perform(patch("/v1/me/profile")
                        .header("Authorization", bearer(tokens))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"rank\":9999,\"verified\":true}"))
                .andExpect(status().isBadRequest());

        mockMvc.perform(post("/v1/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "email":"other-%s@example.test",
                                  "password":"Secure-test-password-2026",
                                  "username":"%s",
                                  "displayName":"Another player",
                                  "locale":"sq",
                                  "ageConfirmed":true
                                }
                                """.formatted(UUID.randomUUID(), username(registration).toUpperCase())))
                .andExpect(status().isConflict());
    }

    @Test
    void passwordNeedsEightCharactersAndTheAgeMustBeEighteen() throws Exception {
        String template = """
                {
                  "email":"age-%s@example.test",
                  "password":"%s",
                  "username":"age_%s",
                  "displayName":"Age check",
                  "locale":"en",
                  "ageConfirmed":true,
                  "dateOfBirth":"%s"
                }
                """;
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        mockMvc.perform(post("/v1/auth/register").contentType(MediaType.APPLICATION_JSON)
                        .content(template.formatted(suffix, "seven77", suffix, "1995-05-05")))
                .andExpect(status().isBadRequest());
        mockMvc.perform(post("/v1/auth/register").contentType(MediaType.APPLICATION_JSON)
                        .content(template.formatted(suffix, "eight888", suffix, LocalDate.now().minusYears(17).toString())))
                .andExpect(status().isBadRequest());
        mockMvc.perform(post("/v1/auth/register").contentType(MediaType.APPLICATION_JSON)
                        .content(template.formatted(suffix, "eight888", suffix, LocalDate.now().plusDays(1).toString())))
                .andExpect(status().isBadRequest());
        mockMvc.perform(post("/v1/auth/register").contentType(MediaType.APPLICATION_JSON)
                        .content(template.formatted(suffix, "eight888", suffix, "1995-05-05")))
                .andExpect(status().isCreated());
        java.sql.Date stored = jdbcTemplate.queryForObject(
                "SELECT date_of_birth FROM player_profiles WHERE username_normalized = ?", java.sql.Date.class, "age_" + suffix);
        org.assertj.core.api.Assertions.assertThat(stored.toLocalDate()).isEqualTo(LocalDate.of(1995, 5, 5));
    }

    @Test
    void profileRetainsSeparateReadOnlyRanksForEachActivity() throws Exception {
        RegistrationResponse registration = createVerifiedUser();
        TokenResponse tokens = login(registration);
        UUID userId = registration.userId();
        mockMvc.perform(put("/v1/me/activities")
                        .header("Authorization", bearer(tokens))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"activitySlugs\":[\"football\",\"counter-strike-2\"]}"))
                .andExpect(status().isOk());

        Instant now = Instant.now();
        jdbcTemplate.update("""
                INSERT INTO player_activity_ranks
                    (user_id, activity_slug, rank_code, score, verified_at, source, updated_at)
                VALUES (?, 'football', 'GOLD_I', 1200, ?, 'ADMIN', ?)
                """, userId, now, now);
        jdbcTemplate.update("""
                INSERT INTO player_activity_ranks
                    (user_id, activity_slug, rank_code, score, verified_at, source, updated_at)
                VALUES (?, 'counter-strike-2', 'SILVER_II', 850, ?, 'EXTERNAL', ?)
                """, userId, now, now);

        mockMvc.perform(get("/v1/me/profile").header("Authorization", bearer(tokens)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.activityRanks", hasSize(2)))
                .andExpect(jsonPath("$.activityRanks[0].activitySlug").value("counter-strike-2"))
                .andExpect(jsonPath("$.activityRanks[0].rankCode").value("SILVER_II"))
                .andExpect(jsonPath("$.activityRanks[1].activitySlug").value("football"))
                .andExpect(jsonPath("$.activityRanks[1].rankCode").value("GOLD_I"));

        mockMvc.perform(patch("/v1/me/profile")
                        .header("Authorization", bearer(tokens))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"rank\":\"DIAMOND\"}"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(put("/v1/me/activities")
                        .header("Authorization", bearer(tokens))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"activitySlugs\":[\"football\"]}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.activityRanks", hasSize(2)));
    }

    @Test
    void verificationCodeIsLockedAfterFiveIncorrectAttempts() throws Exception {
        RegistrationResponse registration = register();
        String wrongCode = registration.debugVerificationCode().equals("000000") ? "000001" : "000000";
        for (int attempt = 0; attempt < 5; attempt++) {
            mockMvc.perform(post("/v1/auth/verify-email")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(json(new VerifyEmailRequest(email(registration), wrongCode))))
                    .andExpect(status().isBadRequest());
        }
        mockMvc.perform(post("/v1/auth/verify-email")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(new VerifyEmailRequest(email(registration), registration.debugVerificationCode()))))
                .andExpect(status().isBadRequest());
    }

    @Test
    void loginRejectsPasswordsThatExceedBcryptByteLimit() throws Exception {
        mockMvc.perform(post("/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(new LoginRequest("missing@example.test", "\uD83D\uDE00".repeat(19)))))
                .andExpect(status().isBadRequest());
    }

    @Test
    void passwordResetUsesOneTimeCodeAndRevokesExistingSessions() throws Exception {
        RegistrationResponse registration = createVerifiedUser();
        TokenResponse oldSession = login(registration);
        String newPassword = "Another-secure-password-2026";
        MvcResult forgotResult = mockMvc.perform(post("/v1/auth/forgot-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(new ForgotPasswordRequest(email(registration)))))
                .andExpect(status().isAccepted())
                .andExpect(jsonPath("$.accepted").value(true))
                .andReturn();
        ForgotPasswordResponse forgot = objectMapper.readValue(
                forgotResult.getResponse().getContentAsString(), ForgotPasswordResponse.class);

        mockMvc.perform(post("/v1/auth/reset-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(new ResetPasswordRequest(
                                email(registration), forgot.debugVerificationCode(), newPassword))))
                .andExpect(status().isNoContent());
        mockMvc.perform(get("/v1/me/profile").header("Authorization", bearer(oldSession)))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(post("/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(new LoginRequest(email(registration), PASSWORD))))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(post("/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(new LoginRequest(email(registration), newPassword))))
                .andExpect(status().isOk());
        mockMvc.perform(post("/v1/auth/reset-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(new ResetPasswordRequest(
                                email(registration), forgot.debugVerificationCode(), newPassword))))
                .andExpect(status().isBadRequest());
    }

    @Test
    void passwordResetDoesNotDiscloseUnknownAccountsAndLocksAfterFiveWrongCodes() throws Exception {
        mockMvc.perform(post("/v1/auth/forgot-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(new ForgotPasswordRequest("unknown@example.test"))))
                .andExpect(status().isAccepted())
                .andExpect(jsonPath("$.accepted").value(true))
                .andExpect(jsonPath("$.debugVerificationCode").doesNotExist());

        RegistrationResponse registration = createVerifiedUser();
        MvcResult forgotResult = mockMvc.perform(post("/v1/auth/forgot-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(new ForgotPasswordRequest(email(registration)))))
                .andExpect(status().isAccepted())
                .andReturn();
        ForgotPasswordResponse forgot = objectMapper.readValue(
                forgotResult.getResponse().getContentAsString(), ForgotPasswordResponse.class);
        String wrongCode = forgot.debugVerificationCode().equals("000000") ? "000001" : "000000";
        ResetPasswordRequest wrongRequest = new ResetPasswordRequest(
                email(registration), wrongCode, "Another-secure-password-2026");
        for (int attempt = 0; attempt < 5; attempt++) {
            mockMvc.perform(post("/v1/auth/reset-password")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(json(wrongRequest)))
                    .andExpect(status().isBadRequest());
        }
        mockMvc.perform(post("/v1/auth/reset-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(new ResetPasswordRequest(
                                email(registration),
                                forgot.debugVerificationCode(),
                                "Another-secure-password-2026"))))
                .andExpect(status().isBadRequest());
    }

    private RegistrationResponse createVerifiedUser() throws Exception {
        RegistrationResponse registration = register();
        mockMvc.perform(post("/v1/auth/verify-email")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(new VerifyEmailRequest(email(registration), registration.debugVerificationCode()))))
                .andExpect(status().isOk());
        return registration;
    }

    private RegistrationResponse register() throws Exception {
        String username = "player_" + UUID.randomUUID().toString().substring(0, 8);
        String email = username + "@example.test";
        String request = """
                {
                  "email":"%s",
                  "password":"%s",
                  "username":"%s",
                  "displayName":"Test Player",
                  "locale":"sq",
                  "ageConfirmed":true
                }
                """.formatted(email, PASSWORD, username);
        MvcResult result = mockMvc.perform(post("/v1/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(request))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.verificationRequired").value(true))
                .andExpect(jsonPath("$.password").doesNotExist())
                .andReturn();
        return objectMapper.readValue(result.getResponse().getContentAsString(), RegistrationResponse.class);
    }

    private TokenResponse login(RegistrationResponse registration) throws Exception {
        MvcResult result = mockMvc.perform(post("/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(new LoginRequest(email(registration), PASSWORD))))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readValue(result.getResponse().getContentAsString(), TokenResponse.class);
    }

    private String json(Object value) throws Exception {
        return objectMapper.writeValueAsString(value);
    }

    private static String email(RegistrationResponse registration) {
        return registration.email();
    }

    private static String username(RegistrationResponse registration) {
        return registration.email().substring(0, registration.email().indexOf('@'));
    }

    private static String bearer(TokenResponse tokens) {
        return "Bearer " + tokens.accessToken();
    }
}
