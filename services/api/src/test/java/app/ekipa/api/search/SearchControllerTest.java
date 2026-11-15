package app.ekipa.api.search;

import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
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
class SearchControllerTest {
    private static final String PASSWORD = "Secure-test-password-2026";
    private static final String ACTIVITY = "counter-strike-2";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Test
    void unifiedSearchReturnsLocalizedActivitiesPlayersAndAvailablePosts() throws Exception {
        TestUser player = verifiedUser();
        TestUser postOwner = verifiedUser();
        selectActivity(postOwner);
        UUID availabilityPostId = createAvailability(postOwner, "PUBLIC", "team scramble");
        String query = "strike";

        mockMvc.perform(get("/v1/search")
                        .param("q", query)
                        .param("locale", "en")
                        .header("Authorization", bearer(player.tokens())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.type == 'ACTIVITY')]", hasSize(1)))
                .andExpect(jsonPath("$[?(@.type == 'PLAYER')]", hasSize(0)))
                .andExpect(jsonPath("$[?(@.id == '%s')]".formatted(availabilityPostId), hasSize(1)))
                .andExpect(jsonPath("$[0].type").value("ACTIVITY"))
                .andExpect(jsonPath("$[0].title").value("Counter-Strike 2"));

        mockMvc.perform(get("/v1/search")
                        .param("q", query)
                        .param("type", "ACTIVITY")
                        .param("locale", "sq")
                        .header("Authorization", bearer(player.tokens())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].type").value("ACTIVITY"))
                .andExpect(jsonPath("$[0].title").value("Counter-Strike 2"));
    }

    @Test
    void availabilitySearchHonorsFriendVisibilityAndBlocks() throws Exception {
        TestUser viewer = verifiedUser();
        TestUser publicOwner = verifiedUser();
        TestUser friendOwner = verifiedUser();
        TestUser blockedOwner = verifiedUser();
        TestUser privateOwner = verifiedUser();
        selectActivity(publicOwner);
        selectActivity(friendOwner);
        selectActivity(blockedOwner);
        selectActivity(privateOwner);
        String marker = "night" + UUID.randomUUID().toString().replace("-", "").substring(0, 7);
        UUID publicPost = createAvailability(publicOwner, "PUBLIC", marker);
        UUID friendPost = createAvailability(friendOwner, "FRIENDS", marker);
        UUID blockedPost = createAvailability(blockedOwner, "PUBLIC", marker);
        UUID privatePost = createAvailability(privateOwner, "PRIVATE", marker);

        addFriendship(viewer.registration().userId(), friendOwner.registration().userId());
        jdbcTemplate.update("INSERT INTO user_blocks (blocker_user_id, blocked_user_id) VALUES (?, ?)",
                viewer.registration().userId(), blockedOwner.registration().userId());

        mockMvc.perform(get("/v1/search")
                        .param("q", marker)
                        .param("type", "AVAILABILITY")
                        .header("Authorization", bearer(viewer.tokens())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(2)))
                .andExpect(jsonPath("$[?(@.id == '%s')]".formatted(publicPost), hasSize(1)))
                .andExpect(jsonPath("$[?(@.id == '%s')]".formatted(friendPost), hasSize(1)))
                .andExpect(jsonPath("$[?(@.id == '%s')]".formatted(blockedPost), hasSize(0)))
                .andExpect(jsonPath("$[?(@.id == '%s')]".formatted(privatePost), hasSize(0)));
    }

    @Test
    void unifiedSearchRequiresAuthenticationAndValidParameters() throws Exception {
        mockMvc.perform(get("/v1/search").param("q", "player"))
                .andExpect(status().isUnauthorized());
        TestUser user = verifiedUser();
        mockMvc.perform(get("/v1/search")
                        .param("q", "x")
                        .header("Authorization", bearer(user.tokens())))
                .andExpect(status().isBadRequest());
        mockMvc.perform(get("/v1/search")
                        .param("q", "valid")
                        .param("type", "TEAM")
                        .header("Authorization", bearer(user.tokens())))
                .andExpect(status().isBadRequest());
        mockMvc.perform(get("/v1/search")
                        .param("q", "valid")
                        .param("locale", "fr")
                        .header("Authorization", bearer(user.tokens())))
                .andExpect(status().isBadRequest());
    }

    private UUID createAvailability(TestUser user, String visibility, String message) throws Exception {
        MvcResult result = mockMvc.perform(post("/v1/availability")
                        .header("Authorization", bearer(user.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "activitySlug":"%s",
                                  "mode":"INDIVIDUAL_LTP",
                                  "message":"%s",
                                  "visibility":"%s",
                                  "expiresAt":"%s"
                                }
                                """.formatted(ACTIVITY, message, visibility, Instant.now().plusSeconds(7200))))
                .andExpect(status().isCreated())
                .andReturn();
        return UUID.fromString(objectMapper.readTree(result.getResponse().getContentAsString()).get("id").asText());
    }

    private void selectActivity(TestUser user) throws Exception {
        mockMvc.perform(put("/v1/me/activities")
                        .header("Authorization", bearer(user.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"activitySlugs\":[\"" + ACTIVITY + "\"]}"))
                .andExpect(status().isOk());
    }

    private void addFriendship(UUID first, UUID second) {
        UUID low = first.compareTo(second) < 0 ? first : second;
        UUID high = first.compareTo(second) < 0 ? second : first;
        jdbcTemplate.update("INSERT INTO friendships (low_user_id, high_user_id) VALUES (?, ?)", low, high);
    }

    private TestUser verifiedUser() throws Exception {
        String username = "unified_" + UUID.randomUUID().toString().substring(0, 8);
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
        return new TestUser(
                registration,
                objectMapper.readValue(loginResult.getResponse().getContentAsString(), TokenResponse.class));
    }

    private static String bearer(TokenResponse tokens) {
        return "Bearer " + tokens.accessToken();
    }

    private record TestUser(RegistrationResponse registration, TokenResponse tokens) {
    }
}
