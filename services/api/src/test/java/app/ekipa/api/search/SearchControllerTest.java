package app.ekipa.api.search;

import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.notNullValue;
import static org.hamcrest.Matchers.nullValue;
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
        TestUser privateProfileOwner = verifiedUser();
        TestUser endedWindowOwner = verifiedUser();
        TestUser platformOwner = verifiedUser();
        selectActivity(publicOwner);
        selectActivity(friendOwner);
        selectActivity(blockedOwner);
        selectActivity(privateOwner);
        selectActivity(privateProfileOwner);
        selectActivity(endedWindowOwner);
        selectActivity(platformOwner);
        setCity(publicOwner, "Skopje");
        setCity(friendOwner, "Bitola");
        String marker = "night" + UUID.randomUUID().toString().replace("-", "").substring(0, 7);
        UUID publicPost = createAvailability(publicOwner, "PUBLIC", marker);
        UUID lfgPost = createAvailability(publicOwner, "PUBLIC", "PLAYER_LFG", marker);
        UUID friendPost = createAvailability(friendOwner, "FRIENDS", marker);
        UUID blockedPost = createAvailability(blockedOwner, "PUBLIC", marker);
        UUID privatePost = createAvailability(privateOwner, "PRIVATE", marker);
        UUID privateProfilePost = createAvailability(privateProfileOwner, "PUBLIC", marker);
        UUID endedWindowPost = createAvailability(endedWindowOwner, "PUBLIC", marker);
        UUID platformPost = createAvailability(platformOwner, "PUBLIC", "INDIVIDUAL_LTP",
                "Looking for a game", marker);
        setDisplayNameCityAndVisibility(privateProfileOwner, "Private city player", "Skopje", "PRIVATE");
        jdbcTemplate.update("UPDATE availability_posts SET available_from = ?, available_until = ? WHERE id = ?",
                java.sql.Timestamp.from(Instant.now().minusSeconds(7200)),
                java.sql.Timestamp.from(Instant.now().minusSeconds(3600)),
                endedWindowPost);

        addFriendship(viewer.registration().userId(), friendOwner.registration().userId());
        jdbcTemplate.update("INSERT INTO user_blocks (blocker_user_id, blocked_user_id) VALUES (?, ?)",
                viewer.registration().userId(), blockedOwner.registration().userId());

        mockMvc.perform(get("/v1/search")
                        .param("q", marker)
                        .param("type", "AVAILABILITY")
                        .header("Authorization", bearer(viewer.tokens())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(5)))
                .andExpect(jsonPath("$[?(@.id == '%s')]".formatted(publicPost), hasSize(1)))
                .andExpect(jsonPath("$[?(@.id == '%s')]".formatted(lfgPost), hasSize(1)))
                .andExpect(jsonPath("$[?(@.id == '%s')]".formatted(friendPost), hasSize(1)))
                .andExpect(jsonPath("$[?(@.id == '%s')]".formatted(privateProfilePost), hasSize(1)))
                .andExpect(jsonPath("$[?(@.id == '%s')].city".formatted(privateProfilePost))
                        .value(hasItem(nullValue())))
                .andExpect(jsonPath("$[?(@.id == '%s')].platform".formatted(platformPost))
                        .value(hasItem(marker)))
                .andExpect(jsonPath("$[?(@.id == '%s')].availableFrom".formatted(platformPost))
                        .value(hasItem(notNullValue())))
                .andExpect(jsonPath("$[?(@.id == '%s')].availableUntil".formatted(platformPost))
                        .value(hasItem(notNullValue())))
                .andExpect(jsonPath("$[?(@.id == '%s')]".formatted(blockedPost), hasSize(0)))
                .andExpect(jsonPath("$[?(@.id == '%s')]".formatted(endedWindowPost), hasSize(0)))
                .andExpect(jsonPath("$[?(@.id == '%s')]".formatted(privatePost), hasSize(0)));

        mockMvc.perform(get("/v1/search")
                        .param("q", marker)
                        .param("type", "AVAILABILITY")
                        .param("city", "sKoPjE")
                        .param("mode", "INDIVIDUAL_LTP")
                        .header("Authorization", bearer(viewer.tokens())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].id").value(publicPost.toString()))
                .andExpect(jsonPath("$[0].city").value("Skopje"));

        mockMvc.perform(get("/v1/search")
                        .param("q", marker)
                        .param("type", "AVAILABILITY")
                        .param("city", "skopje")
                        .param("mode", "PLAYER_LFG")
                        .header("Authorization", bearer(viewer.tokens())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].id").value(lfgPost.toString()))
                .andExpect(jsonPath("$[0].mode").value("PLAYER_LFG"));
    }

    @Test
    void playerSearchCanFilterByPublicProfileCity() throws Exception {
        TestUser viewer = verifiedUser();
        TestUser skopjePlayer = verifiedUser();
        TestUser bitolaPlayer = verifiedUser();
        String marker = "citymarker" + UUID.randomUUID().toString().replace("-", "").substring(0, 7);
        setDisplayNameAndCity(skopjePlayer, marker, "Skopje");
        setDisplayNameAndCity(bitolaPlayer, marker, "Bitola");

        mockMvc.perform(get("/v1/search")
                        .param("q", marker)
                        .param("type", "PLAYER")
                        .param("city", "SKOP")
                        .header("Authorization", bearer(viewer.tokens())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].id").value(skopjePlayer.registration().userId().toString()))
                .andExpect(jsonPath("$[0].city").value("Skopje"));
    }

    @Test
    void unifiedSearchIncludesUpcomingMatchesAndRespectsProfileVisibilityAndBlocks() throws Exception {
        TestUser viewer = verifiedUser();
        TestUser publicOwner = verifiedUser();
        TestUser privateOwner = verifiedUser();
        TestUser blockedOwner = verifiedUser();
        selectActivity(publicOwner);
        selectActivity(privateOwner);
        selectActivity(blockedOwner);
        String marker = "matchsearch" + UUID.randomUUID().toString().replace("-", "").substring(0, 8);
        Instant startAt = Instant.now().plusSeconds(3600);
        UUID publicMatch = createMatch(publicOwner, marker, startAt);
        createMatch(privateOwner, marker, startAt);
        createMatch(blockedOwner, marker, startAt);
        jdbcTemplate.update("UPDATE player_profiles SET visibility = 'PRIVATE' WHERE user_id = ?",
                privateOwner.registration().userId());
        jdbcTemplate.update("INSERT INTO user_blocks (blocker_user_id, blocked_user_id) VALUES (?, ?)",
                viewer.registration().userId(), blockedOwner.registration().userId());

        mockMvc.perform(get("/v1/search")
                        .param("q", marker)
                        .param("type", "MATCH")
                        .header("Authorization", bearer(viewer.tokens())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].id").value(publicMatch.toString()))
                .andExpect(jsonPath("$[0].type").value("MATCH"))
                .andExpect(jsonPath("$[0].matchStartAt", notNullValue()))
                .andExpect(jsonPath("$[0].matchEndAt", notNullValue()))
                .andExpect(jsonPath("$[0].maxPlayers").value(2))
                .andExpect(jsonPath("$[0].participantCount").value(1))
                .andExpect(jsonPath("$[0].availableSpots").value(1));

        mockMvc.perform(get("/v1/search")
                        .param("q", marker)
                        .header("Authorization", bearer(viewer.tokens())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.type == 'MATCH')]", hasSize(1)))
                .andExpect(jsonPath("$[?(@.id == '%s')]".formatted(publicMatch), hasSize(1)));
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
        mockMvc.perform(get("/v1/search")
                        .param("q", "valid")
                        .param("city", "x".repeat(121))
                        .header("Authorization", bearer(user.tokens())))
                .andExpect(status().isBadRequest());
        mockMvc.perform(get("/v1/search")
                        .param("q", "valid")
                        .param("mode", "TEAM_LFO")
                        .header("Authorization", bearer(user.tokens())))
                .andExpect(status().isBadRequest());
    }

    private UUID createAvailability(TestUser user, String visibility, String message) throws Exception {
        return createAvailability(user, visibility, "INDIVIDUAL_LTP", message);
    }

    private UUID createAvailability(TestUser user, String visibility, String mode, String message) throws Exception {
        return createAvailability(user, visibility, mode, message, null);
    }

    private UUID createAvailability(
            TestUser user, String visibility, String mode, String message, String platform) throws Exception {
        Instant availableFrom = platform == null ? null : Instant.now().plusSeconds(60);
        Instant availableUntil = platform == null ? null : Instant.now().plusSeconds(3600);
        MvcResult result = mockMvc.perform(post("/v1/availability")
                        .header("Authorization", bearer(user.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "activitySlug":"%s",
                                  "mode":"%s",
                                  "message":"%s",
                                  "visibility":"%s",
                                  "expiresAt":"%s",
                                  "platform":%s,
                                  "availableFrom":%s,
                                  "availableUntil":%s
                                }
                                """.formatted(
                                ACTIVITY,
                                mode,
                                message,
                                visibility,
                                Instant.now().plusSeconds(7200),
                                platform == null ? "null" : "\"" + platform + "\"",
                                availableFrom == null ? "null" : "\"" + availableFrom + "\"",
                                availableUntil == null ? "null" : "\"" + availableUntil + "\"")))
                .andExpect(status().isCreated())
                .andReturn();
        return UUID.fromString(objectMapper.readTree(result.getResponse().getContentAsString()).get("id").asText());
    }

    private UUID createMatch(TestUser owner, String title, Instant startAt) throws Exception {
        MvcResult result = mockMvc.perform(post("/v1/matches")
                        .header("Authorization", bearer(owner.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "activitySlug":"%s",
                                  "title":"%s",
                                  "description":"Unified search test",
                                  "startAt":"%s",
                                  "endAt":"%s",
                                  "maxPlayers":2
                                }
                                """.formatted(ACTIVITY, title, startAt, startAt.plusSeconds(5400))))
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

    private void setCity(TestUser user, String city) {
        jdbcTemplate.update("UPDATE player_profiles SET city = ? WHERE user_id = ?", city,
                user.registration().userId());
    }

    private void setDisplayNameAndCity(TestUser user, String displayName, String city) {
        jdbcTemplate.update("UPDATE player_profiles SET display_name = ?, city = ? WHERE user_id = ?",
                displayName, city, user.registration().userId());
    }

    private void setDisplayNameCityAndVisibility(TestUser user, String displayName, String city, String visibility) {
        jdbcTemplate.update("UPDATE player_profiles SET display_name = ?, city = ?, visibility = ? WHERE user_id = ?",
                displayName, city, visibility, user.registration().userId());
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
