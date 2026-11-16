package app.ekipa.api.availability;

import static org.hamcrest.Matchers.contains;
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

    @Autowired
    private AvailabilityExpiryService expiryService;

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
                .andExpect(jsonPath("$[?(@.id == '%s')]".formatted(postId), hasSize(1)));

        mockMvc.perform(patch("/v1/availability/{id}", postId)
                        .header("Authorization", bearer(owner.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"visibility\":\"FRIENDS\"}"))
                .andExpect(status().isOk());
        mockMvc.perform(get("/v1/availability")
                        .header("Authorization", bearer(viewer.tokens())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.id == '%s')]".formatted(postId), hasSize(0)));

        jdbcTemplate.update("UPDATE availability_posts SET expires_at = ? WHERE id = ?",
                java.sql.Timestamp.from(Instant.now().minusSeconds(1)), postId);
        mockMvc.perform(get("/v1/availability")
                        .header("Authorization", bearer(viewer.tokens())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.id == '%s')]".formatted(postId), hasSize(0)));
        mockMvc.perform(get("/v1/availability")
                        .header("Authorization", bearer(owner.tokens())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].status").value("EXPIRED"));
    }

    @Test
    void expiryServiceMarksExpiredPostsWithoutWaitingForAReadRequest() throws Exception {
        TestUser owner = verifiedUser();
        UUID postId = createAvailability(owner);
        jdbcTemplate.update("UPDATE availability_posts SET expires_at = ? WHERE id = ?",
                java.sql.Timestamp.from(Instant.now().minusSeconds(1)), postId);

        expiryService.expireDuePosts();

        org.assertj.core.api.Assertions.assertThat(jdbcTemplate.queryForObject(
                "SELECT status FROM availability_posts WHERE id = ?", String.class, postId))
                .isEqualTo("EXPIRED");
    }

    @Test
    void availabilityMatchingReturnsActiveComplementaryVisiblePostsAndHidesBlocks() throws Exception {
        TestUser owner = verifiedUser();
        TestUser publicMatch = verifiedUser();
        TestUser friendMatch = verifiedUser();
        TestUser blockedMatch = verifiedUser();
        TestUser reverseBlockedMatch = verifiedUser();
        TestUser expiredMatch = verifiedUser();
        TestUser incompatibleMatch = verifiedUser();
        createAvailability(owner);
        UUID publicMatchId = createAvailability(publicMatch, "INDIVIDUAL_LTP", "PUBLIC");
        UUID friendMatchId = createAvailability(friendMatch, "INDIVIDUAL_LTP", "FRIENDS");
        UUID blockedMatchId = createAvailability(blockedMatch, "INDIVIDUAL_LTP", "PUBLIC");
        UUID reverseBlockedMatchId = createAvailability(reverseBlockedMatch, "INDIVIDUAL_LTP", "PUBLIC");
        UUID expiredMatchId = createAvailability(expiredMatch, "INDIVIDUAL_LTP", "PUBLIC");
        UUID incompatibleMatchId = createAvailability(incompatibleMatch, "PLAYER_LFG", "PUBLIC");
        setCity(owner, "Skopje");
        setCity(publicMatch, "Skopje");
        setCity(friendMatch, "Skopje");
        grantFriendship(owner.registration().userId(), friendMatch.registration().userId());
        jdbcTemplate.update("INSERT INTO user_blocks (blocker_user_id, blocked_user_id) VALUES (?, ?)",
                owner.registration().userId(), blockedMatch.registration().userId());
        jdbcTemplate.update("INSERT INTO user_blocks (blocker_user_id, blocked_user_id) VALUES (?, ?)",
                reverseBlockedMatch.registration().userId(), owner.registration().userId());
        jdbcTemplate.update("UPDATE availability_posts SET expires_at = ? WHERE id = ?",
                java.sql.Timestamp.from(Instant.now().minusSeconds(1)), expiredMatchId);

        mockMvc.perform(get("/v1/availability/matches")
                        .param("activity", ACTIVITY)
                        .header("Authorization", bearer(owner.tokens())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.id == '%s')]".formatted(publicMatchId), hasSize(1)))
                .andExpect(jsonPath("$[?(@.id == '%s')]".formatted(friendMatchId), hasSize(1)))
                .andExpect(jsonPath("$[?(@.id == '%s')]".formatted(blockedMatchId), hasSize(0)))
                .andExpect(jsonPath("$[?(@.id == '%s')]".formatted(reverseBlockedMatchId), hasSize(0)))
                .andExpect(jsonPath("$[?(@.id == '%s')]".formatted(expiredMatchId), hasSize(0)))
                .andExpect(jsonPath("$[?(@.id == '%s')]".formatted(incompatibleMatchId), hasSize(0)))
                .andExpect(jsonPath("$[?(@.id == '%s')].sameCity".formatted(publicMatchId))
                        .value(contains(true)))
                .andExpect(jsonPath("$[?(@.id == '%s')].sourceMode".formatted(publicMatchId))
                        .value(contains("PLAYER_LFG")))
                .andExpect(jsonPath("$[?(@.id == '%s')].mode".formatted(publicMatchId))
                        .value(contains("INDIVIDUAL_LTP")));
    }

    @Test
    void availabilityMatchingUsesOverlappingTimeWindowsAndCompatiblePlatforms() throws Exception {
        TestUser owner = verifiedUser();
        TestUser overlap = verifiedUser();
        TestUser differentTime = verifiedUser();
        TestUser differentPlatform = verifiedUser();
        TestUser unspecifiedConstraints = verifiedUser();
        TestUser elapsedWindow = verifiedUser();
        Instant start = Instant.now().plusSeconds(3600);
        Instant end = start.plusSeconds(7200);
        createAvailability(owner, "PLAYER_LFG", "PUBLIC", start, end, "PC");
        UUID overlapId = createAvailability(
                overlap, "INDIVIDUAL_LTP", "PUBLIC", start.plusSeconds(3600), end.plusSeconds(3600), "pc");
        UUID differentTimeId = createAvailability(
                differentTime, "INDIVIDUAL_LTP", "PUBLIC", end, end.plusSeconds(3600), "PC");
        UUID differentPlatformId = createAvailability(
                differentPlatform, "INDIVIDUAL_LTP", "PUBLIC", start, end, "PlayStation");
        UUID unspecifiedId = createAvailability(
                unspecifiedConstraints, "INDIVIDUAL_LTP", "PUBLIC", null, null, null);
        UUID elapsedId = createAvailability(
                elapsedWindow, "INDIVIDUAL_LTP", "PUBLIC", start, end, "PC");
        jdbcTemplate.update("UPDATE availability_posts SET available_from = ?, available_until = ? WHERE id = ?",
                java.sql.Timestamp.from(Instant.now().minusSeconds(7200)),
                java.sql.Timestamp.from(Instant.now().minusSeconds(3600)),
                elapsedId);

        mockMvc.perform(get("/v1/availability/matches")
                        .param("activity", ACTIVITY)
                        .header("Authorization", bearer(owner.tokens())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.id == '%s')]".formatted(overlapId), hasSize(1)))
                .andExpect(jsonPath("$[?(@.id == '%s')]".formatted(unspecifiedId), hasSize(1)))
                .andExpect(jsonPath("$[?(@.id == '%s')]".formatted(differentTimeId), hasSize(0)))
                .andExpect(jsonPath("$[?(@.id == '%s')]".formatted(differentPlatformId), hasSize(0)))
                .andExpect(jsonPath("$[?(@.id == '%s')]".formatted(elapsedId), hasSize(0)))
                .andExpect(jsonPath("$[?(@.id == '%s')].platform".formatted(overlapId)).value(contains("pc")));
    }

    @Test
    void availabilityCreationRejectsIncompleteOrInvalidTimeWindows() throws Exception {
        TestUser owner = verifiedUser();
        mockMvc.perform(put("/v1/me/activities")
                        .header("Authorization", bearer(owner.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"activitySlugs\":[\"" + ACTIVITY + "\"]}"))
                .andExpect(status().isOk());

        String partialWindow = """
                {"activitySlug":"%s","mode":"PLAYER_LFG","visibility":"PUBLIC",
                 "expiresAt":"%s","availableFrom":"%s","availableUntil":null}
                """.formatted(ACTIVITY, Instant.now().plusSeconds(7200), Instant.now().plusSeconds(3600));
        mockMvc.perform(post("/v1/availability")
                        .header("Authorization", bearer(owner.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(partialWindow))
                .andExpect(status().isUnprocessableEntity());

        String afterExpiry = """
                {"activitySlug":"%s","mode":"PLAYER_LFG","visibility":"PUBLIC",
                 "expiresAt":"%s","availableFrom":"%s","availableUntil":"%s"}
                """.formatted(ACTIVITY, Instant.now().plusSeconds(3600),
                Instant.now().plusSeconds(7200), Instant.now().plusSeconds(10800));
        mockMvc.perform(post("/v1/availability")
                        .header("Authorization", bearer(owner.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(afterExpiry))
                .andExpect(status().isUnprocessableEntity());

        Instant now = Instant.now();
        String availableNow = """
                {"activitySlug":"%s","mode":"PLAYER_LFG","visibility":"PUBLIC",
                 "expiresAt":"%s","availableFrom":"%s","availableUntil":"%s"}
                """.formatted(ACTIVITY, now.plusSeconds(7200), now.minusSeconds(10), now.plusSeconds(3600));
        mockMvc.perform(post("/v1/availability")
                        .header("Authorization", bearer(owner.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(availableNow))
                .andExpect(status().isCreated());
    }

    @Test
    void availabilityMatchingRequiresAuthenticationAndEnforcesRateLimit() throws Exception {
        mockMvc.perform(get("/v1/availability/matches"))
                .andExpect(status().isUnauthorized());
        TestUser owner = verifiedUser();
        createAvailability(owner);

        for (int request = 0; request < 30; request++) {
            mockMvc.perform(get("/v1/availability/matches")
                            .header("Authorization", bearer(owner.tokens())))
                    .andExpect(status().isOk());
        }
        mockMvc.perform(get("/v1/availability/matches")
                        .header("Authorization", bearer(owner.tokens())))
                .andExpect(status().isTooManyRequests());
    }

    @Test
    void availabilityInvitationsRequireFriendshipAndExplicitAcceptance() throws Exception {
        TestUser owner = verifiedUser();
        TestUser friend = verifiedUser();
        grantFriendship(owner.registration().userId(), friend.registration().userId());
        UUID availabilityId = createAvailability(owner);

        MvcResult invitationResult = mockMvc.perform(post("/v1/availability/{id}/invite", availabilityId)
                        .header("Authorization", bearer(owner.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"userId\":\"" + friend.registration().userId() + "\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PENDING"))
                .andExpect(jsonPath("$.incoming").value(false))
                .andReturn();
        UUID invitationId = UUID.fromString(
                objectMapper.readTree(invitationResult.getResponse().getContentAsString()).get("id").asText());

        mockMvc.perform(get("/v1/availability/invitations")
                        .header("Authorization", bearer(friend.tokens())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].incoming").value(true))
                .andExpect(jsonPath("$[0].ownerUserId").value(owner.registration().userId().toString()));

        mockMvc.perform(post("/v1/availability/invitations/{id}/accept", invitationId)
                        .header("Authorization", bearer(friend.tokens())))
                .andExpect(status().isNoContent());
        mockMvc.perform(post("/v1/availability/invitations/{id}/accept", invitationId)
                        .header("Authorization", bearer(friend.tokens())))
                .andExpect(status().isNoContent());
        mockMvc.perform(get("/v1/availability/invitations")
                        .header("Authorization", bearer(friend.tokens())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(0)));
        mockMvc.perform(get("/v1/availability/invitations")
                        .header("Authorization", bearer(owner.tokens())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].status").value("ACCEPTED"))
                .andExpect(jsonPath("$[0].incoming").value(false));
        mockMvc.perform(post("/v1/availability/{id}/invite", availabilityId)
                        .header("Authorization", bearer(owner.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"userId\":\"" + friend.registration().userId() + "\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ACCEPTED"));
        org.assertj.core.api.Assertions.assertThat(jdbcTemplate.queryForObject(
                "SELECT status FROM availability_invitations WHERE id = ?", String.class, invitationId))
                .isEqualTo("ACCEPTED");
    }

    @Test
    void availabilityInvitationsRejectNonFriendsBlocksAndNonOwners() throws Exception {
        TestUser owner = verifiedUser();
        TestUser other = verifiedUser();
        UUID availabilityId = createAvailability(owner);

        mockMvc.perform(post("/v1/availability/{id}/invite", availabilityId)
                        .header("Authorization", bearer(owner.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"userId\":\"" + other.registration().userId() + "\"}"))
                .andExpect(status().isNotFound());

        grantFriendship(owner.registration().userId(), other.registration().userId());
        mockMvc.perform(post("/v1/availability/{id}/invite", availabilityId)
                        .header("Authorization", bearer(other.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"userId\":\"" + owner.registration().userId() + "\"}"))
                .andExpect(status().isNotFound());

        MvcResult invitation = mockMvc.perform(post("/v1/availability/{id}/invite", availabilityId)
                        .header("Authorization", bearer(owner.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"userId\":\"" + other.registration().userId() + "\"}"))
                .andExpect(status().isOk())
                .andReturn();
        UUID invitationId = UUID.fromString(
                objectMapper.readTree(invitation.getResponse().getContentAsString()).get("id").asText());
        jdbcTemplate.update("INSERT INTO user_blocks (blocker_user_id, blocked_user_id) VALUES (?, ?)",
                owner.registration().userId(), other.registration().userId());
        mockMvc.perform(post("/v1/availability/{id}/invite", availabilityId)
                        .header("Authorization", bearer(owner.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"userId\":\"" + other.registration().userId() + "\"}"))
                .andExpect(status().isNotFound());
        mockMvc.perform(get("/v1/availability/invitations")
                        .header("Authorization", bearer(other.tokens())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(0)));
        mockMvc.perform(post("/v1/availability/invitations/{id}/accept", invitationId)
                        .header("Authorization", bearer(other.tokens())))
                .andExpect(status().isNotFound());
    }

    @Test
    void availabilityInvitationsCanBeDeclinedResentAndCancelledByOwner() throws Exception {
        TestUser owner = verifiedUser();
        TestUser friend = verifiedUser();
        grantFriendship(owner.registration().userId(), friend.registration().userId());
        UUID availabilityId = createAvailability(owner);
        MvcResult invitation = mockMvc.perform(post("/v1/availability/{id}/invite", availabilityId)
                        .header("Authorization", bearer(owner.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"userId\":\"" + friend.registration().userId() + "\"}"))
                .andExpect(status().isOk())
                .andReturn();
        UUID invitationId = UUID.fromString(
                objectMapper.readTree(invitation.getResponse().getContentAsString()).get("id").asText());

        mockMvc.perform(post("/v1/availability/invitations/{id}/decline", invitationId)
                        .header("Authorization", bearer(friend.tokens())))
                .andExpect(status().isNoContent());
        mockMvc.perform(post("/v1/availability/{id}/invite", availabilityId)
                        .header("Authorization", bearer(owner.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"userId\":\"" + friend.registration().userId() + "\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PENDING"));
        mockMvc.perform(post("/v1/availability/invitations/{id}/cancel", invitationId)
                        .header("Authorization", bearer(owner.tokens())))
                .andExpect(status().isNoContent());
        mockMvc.perform(get("/v1/availability/invitations")
                        .header("Authorization", bearer(friend.tokens())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(0)));
    }

    private UUID createAvailability(TestUser owner) throws Exception {
        return createAvailability(owner, "PLAYER_LFG", "PUBLIC");
    }

    private UUID createAvailability(TestUser owner, String mode, String visibility) throws Exception {
        return createAvailability(owner, mode, visibility, null, null, null);
    }

    private UUID createAvailability(
            TestUser owner, String mode, String visibility, Instant availableFrom, Instant availableUntil, String platform)
            throws Exception {
        mockMvc.perform(put("/v1/me/activities")
                        .header("Authorization", bearer(owner.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"activitySlugs\":[\"" + ACTIVITY + "\"]}"))
                .andExpect(status().isOk());
        MvcResult result = mockMvc.perform(post("/v1/availability")
                        .header("Authorization", bearer(owner.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(createRequest(mode, visibility, availableFrom, availableUntil, platform)))
                .andExpect(status().isCreated())
                .andReturn();
        return UUID.fromString(objectMapper.readTree(result.getResponse().getContentAsString()).get("id").asText());
    }

    private void setCity(TestUser user, String city) {
        jdbcTemplate.update("UPDATE player_profiles SET city = ? WHERE user_id = ?", city,
                user.registration().userId());
    }

    private void grantFriendship(UUID first, UUID second) {
        UUID low = first.compareTo(second) < 0 ? first : second;
        UUID high = first.compareTo(second) < 0 ? second : first;
        jdbcTemplate.update("INSERT INTO friendships (low_user_id, high_user_id) VALUES (?, ?)", low, high);
    }

    private String createRequest(String visibility) {
        return createRequest("PLAYER_LFG", visibility);
    }

    private String createRequest(String mode, String visibility) {
        return createRequest(mode, visibility, null, null, null);
    }

    private String createRequest(
            String mode, String visibility, Instant availableFrom, Instant availableUntil, String platform) {
        return """
                {
                  "activitySlug":"%s",
                  "mode":"%s",
                  "message":"Looking for a game",
                  "visibility":"%s",
                  "expiresAt":"%s",
                  "availableFrom":%s,
                  "availableUntil":%s,
                  "platform":%s
                }
                """.formatted(
                ACTIVITY,
                mode,
                visibility,
                Instant.now().plusSeconds(24 * 3600),
                jsonValue(availableFrom),
                jsonValue(availableUntil),
                platform == null ? "null" : "\"" + platform + "\"");
    }

    private static String jsonValue(Instant value) {
        return value == null ? "null" : "\"" + value + "\"";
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
