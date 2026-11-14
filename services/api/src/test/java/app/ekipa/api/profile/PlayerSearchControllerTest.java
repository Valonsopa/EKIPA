package app.ekipa.api.profile;

import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.ObjectMapper;
import app.ekipa.api.auth.LoginRequest;
import app.ekipa.api.auth.RegistrationResponse;
import app.ekipa.api.auth.TokenResponse;
import app.ekipa.api.auth.VerifyEmailRequest;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class PlayerSearchControllerTest {
    private static final String PASSWORD = "Secure-test-password-2026";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Test
    void searchRequiresAuthenticationAndValidQuery() throws Exception {
        mockMvc.perform(get("/v1/players/search").param("q", "player"))
                .andExpect(status().isUnauthorized());
        TokenResponse tokens = verifiedPlayer("search_" + UUID.randomUUID().toString().substring(0, 8), "Player");

        mockMvc.perform(get("/v1/players/search")
                        .param("q", "x")
                        .header("Authorization", bearer(tokens)))
                .andExpect(status().isBadRequest());
        mockMvc.perform(get("/v1/players/search")
                        .param("q", "x".repeat(51))
                        .header("Authorization", bearer(tokens)))
                .andExpect(status().isBadRequest());
    }

    @Test
    void searchIsRateLimitedPerAuthenticatedUser() throws Exception {
        TokenResponse tokens = verifiedPlayer("limited_" + UUID.randomUUID().toString().substring(0, 8), "Player");
        for (int attempt = 0; attempt < 30; attempt++) {
            mockMvc.perform(get("/v1/players/search")
                            .param("q", "player")
                            .header("Authorization", bearer(tokens)))
                    .andExpect(status().isOk());
        }

        mockMvc.perform(get("/v1/players/search")
                        .param("q", "player")
                        .header("Authorization", bearer(tokens)))
                .andExpect(status().isTooManyRequests());
    }

    @Test
    void searchReturnsOnlyVerifiedPublicProfilesAndNeverExposesAccountData() throws Exception {
        String query = "seek" + UUID.randomUUID().toString().replace("-", "").substring(0, 8);
        TokenResponse publicPlayer = verifiedPlayer(
                "public_" + UUID.randomUUID().toString().substring(0, 8), "Lookup " + query);
        TokenResponse friendsOnlyPlayer = verifiedPlayer(
                "friends_" + UUID.randomUUID().toString().substring(0, 8), "Lookup " + query);
        TokenResponse privatePlayer = verifiedPlayer(
                "private_" + UUID.randomUUID().toString().substring(0, 8), "Lookup " + query);
        RegistrationResponse unverifiedPlayer = register(
                "pending_" + UUID.randomUUID().toString().substring(0, 8), "Lookup " + query);

        updateVisibility(publicPlayer, "PUBLIC");
        updateVisibility(friendsOnlyPlayer, "FRIENDS");
        updateVisibility(privatePlayer, "PRIVATE");
        mockMvc.perform(put("/v1/me/activities")
                        .header("Authorization", bearer(publicPlayer))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"activitySlugs\":[\"counter-strike-2\"]}"))
                .andExpect(status().isOk());

        mockMvc.perform(get("/v1/players/search")
                        .param("q", query)
                        .header("Authorization", bearer(publicPlayer)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].displayName").value("Lookup " + query))
                .andExpect(jsonPath("$[0].activitySlugs[0]").value("counter-strike-2"))
                .andExpect(jsonPath("$[0].email").doesNotExist())
                .andExpect(jsonPath("$[0].emailVerified").doesNotExist())
                .andExpect(jsonPath("$[0].password").doesNotExist());

        mockMvc.perform(get("/v1/players/search")
                        .param("q", query)
                        .param("activity", "football")
                        .header("Authorization", bearer(publicPlayer)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(0)));

        mockMvc.perform(get("/v1/players/search")
                        .param("q", unverifiedPlayer.email().substring(0, 4))
                        .header("Authorization", bearer(publicPlayer)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(0)));
    }

    private TokenResponse verifiedPlayer(String username, String displayName) throws Exception {
        RegistrationResponse registration = register(username, displayName);
        mockMvc.perform(post("/v1/auth/verify-email")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(new VerifyEmailRequest(
                                registration.email(), registration.debugVerificationCode()))))
                .andExpect(status().isOk());
        MvcResult result = mockMvc.perform(post("/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(new LoginRequest(registration.email(), PASSWORD))))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readValue(result.getResponse().getContentAsString(), TokenResponse.class);
    }

    private RegistrationResponse register(String username, String displayName) throws Exception {
        String email = username + "@example.test";
        String request = """
                {
                  "email":"%s",
                  "password":"%s",
                  "username":"%s",
                  "displayName":"%s",
                  "locale":"en",
                  "ageConfirmed":true
                }
                """.formatted(email, PASSWORD, username, displayName);
        MvcResult result = mockMvc.perform(post("/v1/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(request))
                .andExpect(status().isCreated())
                .andReturn();
        return objectMapper.readValue(result.getResponse().getContentAsString(), RegistrationResponse.class);
    }

    private void updateVisibility(TokenResponse tokens, String visibility) throws Exception {
        mockMvc.perform(patch("/v1/me/profile")
                        .header("Authorization", bearer(tokens))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"visibility\":\"" + visibility + "\"}"))
                .andExpect(status().isOk());
    }

    private String json(Object value) throws Exception {
        return objectMapper.writeValueAsString(value);
    }

    private static String bearer(TokenResponse tokens) {
        return "Bearer " + tokens.accessToken();
    }
}
