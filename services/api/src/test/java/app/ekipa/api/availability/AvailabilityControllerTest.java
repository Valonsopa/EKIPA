package app.ekipa.api.availability;

import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import app.ekipa.api.auth.LoginRequest;
import app.ekipa.api.auth.RegistrationResponse;
import app.ekipa.api.auth.TokenResponse;
import app.ekipa.api.auth.VerifyEmailRequest;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Instant;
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
class AvailabilityControllerTest {
    private static final String PASSWORD = "Secure-test-password-2026";
    private static final String ACTIVITY = "counter-strike-2";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Test
    void availabilityRequiresSelectedActivityAndIsVisibleAccordingToPrivacy() throws Exception {
        TestUser owner = verifiedUser();
        TestUser viewer = verifiedUser();
        mockMvc.perform(post("/v1/availability")
                        .header("Authorization", bearer(owner.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(createRequest("PUBLIC")))
                .andExpect(status().isUnprocessableEntity());

        mockMvc.perform(put("/v1/me/activities")
                        .header("Authorization", bearer(owner.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"activitySlugs\":[\"" + ACTIVITY + "\"]}"))
                .andExpect(status().isOk());

        MvcResult result = mockMvc.perform(post("/v1/availability")
                        .header("Authorization", bearer(owner.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(createRequest("PUBLIC")))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.mode").value("PLAYER_LFG"))
                .andExpect(jsonPath("$.status").value("OPEN"))
                .andReturn();
        UUID postId = UUID.fromString(
                objectMapper.readTree(result.getResponse().getContentAsString()).get("id").asText());

        mockMvc.perform(get("/v1/availability")
                        .param("activity", ACTIVITY)
                        .header("Authorization", bearer(viewer.tokens())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)));

        mockMvc.perform(patch("/v1/availability/{id}", postId)
                        .header("Authorization", bearer(owner.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"visibility\":\"FRIENDS\"}"))
                .andExpect(status().isOk());
        mockMvc.perform(get("/v1/availability")
                        .header("Authorization", bearer(viewer.tokens())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(0)));

        jdbcTemplate.update("UPDATE availability_posts SET expires_at = ? WHERE id = ?",
                java.sql.Timestamp.from(Instant.now().minusSeconds(1)), postId);
        mockMvc.perform(get("/v1/availability")
                        .header("Authorization", bearer(viewer.tokens())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(0)));
        mockMvc.perform(get("/v1/availability")
                        .header("Authorization", bearer(owner.tokens())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].status").value("EXPIRED"));
    }

    private String createRequest(String visibility) {
        return """
                {
                  "activitySlug":"%s",
                  "mode":"PLAYER_LFG",
                  "message":"Looking for a game",
                  "visibility":"%s",
                  "expiresAt":"%s"
                }
                """.formatted(ACTIVITY, visibility, Instant.now().plusSeconds(7200));
    }

    private TestUser verifiedUser() throws Exception {
        String username = "availability_" + UUID.randomUUID().toString().substring(0, 8);
        String email = username + "@example.test";
        String request = """
                {
                  "email":"%s",
                  "password":"%s",
                  "username":"%s",
                  "displayName":"Player %s",
                  "locale":"en",
                  "ageConfirmed":true
                }
                """.formatted(email, PASSWORD, username, username);
        MvcResult registrationResult = mockMvc.perform(post("/v1/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(request))
                .andExpect(status().isCreated())
                .andReturn();
        RegistrationResponse registration = objectMapper.readValue(
                registrationResult.getResponse().getContentAsString(), RegistrationResponse.class);
        mockMvc.perform(post("/v1/auth/verify-email")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new VerifyEmailRequest(
                                registration.email(), registration.debugVerificationCode()))))
                .andExpect(status().isOk());
        MvcResult loginResult = mockMvc.perform(post("/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new LoginRequest(registration.email(), PASSWORD))))
                .andExpect(status().isOk())
                .andReturn();
        return new TestUser(objectMapper.readValue(loginResult.getResponse().getContentAsString(), TokenResponse.class));
    }

    private static String bearer(TokenResponse tokens) {
        return "Bearer " + tokens.accessToken();
    }

    private record TestUser(TokenResponse tokens) {
    }
}
