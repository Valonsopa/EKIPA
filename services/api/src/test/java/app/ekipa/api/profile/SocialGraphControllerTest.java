package app.ekipa.api.profile;

import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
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
class SocialGraphControllerTest {
    private static final String PASSWORD = "Secure-test-password-2026";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Test
    void friendRequestIsIdempotentAndAcceptanceCreatesSymmetricFriendship() throws Exception {
        TestUser requester = verifiedUser("requester");
        TestUser recipient = verifiedUser("recipient");

        mockMvc.perform(post("/v1/friends/requests")
                        .header("Authorization", bearer(requester.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"userId\":\"" + recipient.registration().userId() + "\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PENDING"))
                .andExpect(jsonPath("$.incoming").value(false));
        mockMvc.perform(post("/v1/friends/requests")
                        .header("Authorization", bearer(requester.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"userId\":\"" + recipient.registration().userId() + "\"}"))
                .andExpect(status().isOk());
        updateVisibility(recipient.tokens(), "FRIENDS");
        mockMvc.perform(get("/v1/friends/requests")
                        .header("Authorization", bearer(recipient.tokens())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].incoming").value(true))
                .andExpect(jsonPath("$[0].email").doesNotExist());

        mockMvc.perform(get("/v1/players/search")
                        .param("q", recipient.registration().email().substring(0, 7))
                        .header("Authorization", bearer(requester.tokens())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(0)));

        mockMvc.perform(post("/v1/friends/{userId}/accept", requester.registration().userId())
                        .header("Authorization", bearer(recipient.tokens())))
                .andExpect(status().isNoContent());
        mockMvc.perform(post("/v1/friends/{userId}/accept", requester.registration().userId())
                        .header("Authorization", bearer(recipient.tokens())))
                .andExpect(status().isNoContent());
        mockMvc.perform(get("/v1/friends").header("Authorization", bearer(requester.tokens())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].id").value(recipient.registration().userId().toString()));
        mockMvc.perform(get("/v1/friends").header("Authorization", bearer(recipient.tokens())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)));
        mockMvc.perform(get("/v1/players/search")
                        .param("q", recipient.registration().email().substring(0, 7))
                        .header("Authorization", bearer(requester.tokens())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)));

        mockMvc.perform(delete("/v1/friends/{userId}", requester.registration().userId())
                        .header("Authorization", bearer(recipient.tokens())))
                .andExpect(status().isNoContent());
        mockMvc.perform(get("/v1/friends").header("Authorization", bearer(requester.tokens())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(0)));
        mockMvc.perform(get("/v1/players/search")
                        .param("q", recipient.registration().email().substring(0, 7))
                        .header("Authorization", bearer(requester.tokens())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(0)));
    }

    @Test
    void blocksRemoveFriendshipAndHideProfilesFromBothSearchDirections() throws Exception {
        TestUser blocker = verifiedUser("blocker");
        TestUser blocked = verifiedUser("blocked");
        mockMvc.perform(post("/v1/friends/requests")
                        .header("Authorization", bearer(blocker.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"userId\":\"" + blocked.registration().userId() + "\"}"))
                .andExpect(status().isOk());
        mockMvc.perform(post("/v1/friends/{userId}/accept", blocker.registration().userId())
                        .header("Authorization", bearer(blocked.tokens())))
                .andExpect(status().isNoContent());

        mockMvc.perform(post("/v1/blocks")
                        .header("Authorization", bearer(blocker.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"userId\":\"" + blocked.registration().userId() + "\"}"))
                .andExpect(status().isNoContent());
        mockMvc.perform(get("/v1/friends").header("Authorization", bearer(blocker.tokens())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(0)));
        mockMvc.perform(get("/v1/blocks").header("Authorization", bearer(blocker.tokens())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)));

        mockMvc.perform(get("/v1/players/search")
                        .param("q", blocked.registration().email().substring(0, 7))
                        .header("Authorization", bearer(blocker.tokens())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(0)));
        mockMvc.perform(get("/v1/players/search")
                        .param("q", blocker.registration().email().substring(0, 7))
                        .header("Authorization", bearer(blocked.tokens())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(0)));
        mockMvc.perform(post("/v1/friends/requests")
                        .header("Authorization", bearer(blocked.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"userId\":\"" + blocker.registration().userId() + "\"}"))
                .andExpect(status().isNotFound());

        mockMvc.perform(delete("/v1/blocks/{userId}", blocked.registration().userId())
                        .header("Authorization", bearer(blocker.tokens())))
                .andExpect(status().isNoContent());
        mockMvc.perform(get("/v1/players/search")
                        .param("q", blocker.registration().email().substring(0, 7))
                        .header("Authorization", bearer(blocked.tokens())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)));
    }

    @Test
    void rejectsSelfRequestsAndUnknownRecipients() throws Exception {
        TestUser user = verifiedUser("self");
        mockMvc.perform(post("/v1/friends/requests")
                        .header("Authorization", bearer(user.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"userId\":\"" + user.registration().userId() + "\"}"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(post("/v1/friends/requests")
                        .header("Authorization", bearer(user.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"userId\":\"" + UUID.randomUUID() + "\"}"))
                .andExpect(status().isNotFound());

        TestUser privateUser = verifiedUser("private");
        updateVisibility(privateUser.tokens(), "PRIVATE");
        mockMvc.perform(post("/v1/friends/requests")
                        .header("Authorization", bearer(user.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"userId\":\"" + privateUser.registration().userId() + "\"}"))
                .andExpect(status().isNotFound());
    }

    @Test
    void friendRequestSendingIsRateLimitedPerAuthenticatedUser() throws Exception {
        String unique = UUID.randomUUID().toString().replace("-", "").substring(0, 8);
        TestUser requester = verifiedUser("rlsender" + unique);
        TestUser recipient = verifiedUser("rltarget" + unique);
        String request = "{\"userId\":\"" + recipient.registration().userId() + "\"}";

        for (int attempt = 0; attempt < 10; attempt++) {
            mockMvc.perform(post("/v1/friends/requests")
                            .header("Authorization", bearer(requester.tokens()))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(request))
                    .andExpect(status().isOk());
        }

        mockMvc.perform(post("/v1/friends/requests")
                        .header("Authorization", bearer(requester.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(request))
                .andExpect(status().isTooManyRequests());
    }

    @Test
    void pendingRequestsCanBeCancelledDeclinedAndSentAgain() throws Exception {
        TestUser requester = verifiedUser("sender");
        TestUser recipient = verifiedUser("receiver");
        String target = "{\"userId\":\"" + recipient.registration().userId() + "\"}";

        mockMvc.perform(post("/v1/friends/requests")
                        .header("Authorization", bearer(requester.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(target))
                .andExpect(status().isOk());
        mockMvc.perform(delete("/v1/friends/requests/{userId}", recipient.registration().userId())
                        .header("Authorization", bearer(requester.tokens())))
                .andExpect(status().isNoContent());
        mockMvc.perform(post("/v1/friends/requests")
                        .header("Authorization", bearer(requester.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(target))
                .andExpect(status().isOk());
        mockMvc.perform(post("/v1/friends/{userId}/decline", requester.registration().userId())
                        .header("Authorization", bearer(recipient.tokens())))
                .andExpect(status().isNoContent());
        mockMvc.perform(post("/v1/friends/requests")
                        .header("Authorization", bearer(requester.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(target))
                .andExpect(status().isOk());
        mockMvc.perform(get("/v1/friends/requests")
                        .header("Authorization", bearer(recipient.tokens())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].status").value("PENDING"));
    }

    private TestUser verifiedUser(String label) throws Exception {
        String username = label + "_" + UUID.randomUUID().toString().substring(0, 8);
        RegistrationResponse registration = register(username, "Search " + username);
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
        return new TestUser(
                registration,
                objectMapper.readValue(result.getResponse().getContentAsString(), TokenResponse.class));
    }

    private RegistrationResponse register(String username, String displayName) throws Exception {
        String request = """
                {
                  "email":"%s@example.test",
                  "password":"%s",
                  "username":"%s",
                  "displayName":"%s",
                  "locale":"en",
                  "ageConfirmed":true
                }
                """.formatted(username, PASSWORD, username, displayName);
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

    private record TestUser(RegistrationResponse registration, TokenResponse tokens) {
    }
}
