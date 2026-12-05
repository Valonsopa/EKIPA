package app.ekipa.api.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.clearInvocations;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import app.ekipa.api.support.TestApi;
import app.ekipa.api.support.TestApi.User;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.net.URI;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/**
 * API security review (launch-polish): probes of authentication, authorisation, sanctions, input handling and
 * account deletion that the feature suites do not cover. Findings and their status are in
 * docs/design/api-security-review.md; each test here is the regression test of one finding or one passed probe.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class ApiSecurityReviewTest {
    private static final String FOOTBALL = "football";

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private JdbcTemplate jdbcTemplate;
    @MockitoSpyBean private PasswordEncoder passwordEncoder;

    private TestApi api;

    @BeforeEach
    void setUp() {
        api = new TestApi(mockMvc, objectMapper, jdbcTemplate);
    }

    // ---- Authentication: every protected route answers 401 with a code, whatever the bearer looks like ----

    private static final List<String[]> PROTECTED_ROUTES = List.of(
            new String[] {"GET", "/v1/me"},
            new String[] {"PATCH", "/v1/me/profile"},
            new String[] {"PUT", "/v1/me/activities"},
            new String[] {"GET", "/v1/me/sessions"},
            new String[] {"DELETE", "/v1/me/sessions/00000000-0000-0000-0000-000000000001"},
            new String[] {"POST", "/v1/auth/logout"},
            new String[] {"GET", "/v1/me/account-deletion"},
            new String[] {"POST", "/v1/me/account-deletion"},
            new String[] {"DELETE", "/v1/me/account-deletion"},
            new String[] {"GET", "/v1/players/search?q=ab"},
            new String[] {"GET", "/v1/search?q=ab"},
            new String[] {"GET", "/v1/friends"},
            new String[] {"POST", "/v1/friends/requests"},
            new String[] {"GET", "/v1/blocks"},
            new String[] {"POST", "/v1/blocks"},
            new String[] {"GET", "/v1/availability"},
            new String[] {"POST", "/v1/availability"},
            new String[] {"PATCH", "/v1/availability/00000000-0000-0000-0000-000000000001"},
            new String[] {"GET", "/v1/matches"},
            new String[] {"POST", "/v1/matches"},
            new String[] {"GET", "/v1/matches/00000000-0000-0000-0000-000000000001"},
            new String[] {"GET", "/v1/matches/00000000-0000-0000-0000-000000000001/participants"},
            new String[] {"POST", "/v1/matches/00000000-0000-0000-0000-000000000001/join"},
            new String[] {"POST", "/v1/matches/00000000-0000-0000-0000-000000000001/cancel"},
            new String[] {"GET", "/v1/casual-squads"},
            new String[] {"POST", "/v1/casual-squads"},
            new String[] {"GET", "/v1/teams"},
            new String[] {"POST", "/v1/teams"},
            new String[] {"DELETE", "/v1/teams/00000000-0000-0000-0000-000000000001"},
            new String[] {"GET", "/v1/teams/00000000-0000-0000-0000-000000000001/members"},
            new String[] {"GET", "/v1/team-matches"},
            new String[] {"GET", "/v1/team-matches/00000000-0000-0000-0000-000000000001"},
            new String[] {"GET", "/v1/tournaments"},
            new String[] {"POST", "/v1/tournaments"},
            new String[] {"POST", "/v1/tournaments/00000000-0000-0000-0000-000000000001/start"},
            new String[] {"GET", "/v1/ratings/leaderboard?activitySlug=football"},
            new String[] {"GET", "/v1/seasons?activitySlug=football"},
            new String[] {"GET", "/v1/venues"},
            new String[] {"POST", "/v1/reports"},
            new String[] {"GET", "/v1/me/moderation"},
            new String[] {"GET", "/v1/me/steam"},
            new String[] {"GET", "/v1/me/faceit"},
            new String[] {"GET", "/v1/me/identity-verification"},
            new String[] {"GET", "/v1/admin/dashboard"},
            new String[] {"GET", "/v1/admin/users"},
            new String[] {"GET", "/v1/moderation/reports"},
            new String[] {"GET", "/v1/admin/team-creator-licenses"},
            new String[] {"POST", "/v1/admin/seasons"},
            new String[] {"GET", "/actuator/metrics"},
            new String[] {"GET", "/v1/does-not-exist"});

    @Test
    void everyProtectedRouteAnswers401WithACodeForMissingOrMalformedCredentials() throws Exception {
        String[] authorizations = {
                null,
                "",
                "Bearer",
                "Bearer ",
                "Bearer not-a-token",
                "bearer lowercase-scheme",
                "Basic dXNlcjpwYXNz",
                "Bearer " + "A".repeat(500),
                "Bearer ' OR 1=1 --"};
        for (String[] route : PROTECTED_ROUTES) {
            for (String authorization : authorizations) {
                MockHttpServletRequestBuilder request = builder(route[0], route[1])
                        .contentType(MediaType.APPLICATION_JSON).content("{}");
                if (authorization != null) {
                    request.header("Authorization", authorization);
                }
                MvcResult result = mockMvc.perform(request).andReturn();
                assertThat(result.getResponse().getStatus())
                        .as("%s %s with Authorization=%s", route[0], route[1], authorization)
                        .isEqualTo(401);
                assertThat(result.getResponse().getContentAsString()).contains("UNAUTHENTICATED");
            }
        }
    }

    @Test
    void aLoggedOutOrRevokedSessionCannotUseOrRefreshItsTokens() throws Exception {
        User user = api.verifiedUser("logout");
        mockMvc.perform(post("/v1/auth/logout").header("Authorization", user.bearer()))
                .andExpect(status().isNoContent());
        mockMvc.perform(get("/v1/me").header("Authorization", user.bearer())).andExpect(status().isUnauthorized());
        mockMvc.perform(post("/v1/auth/refresh").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"refreshToken\":\"" + user.tokens().refreshToken() + "\"}"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void anAccessTokenCannotBeUsedAsARefreshTokenOrTheOtherWayAround() throws Exception {
        User user = api.verifiedUser("swap");
        mockMvc.perform(post("/v1/auth/refresh").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"refreshToken\":\"" + user.tokens().accessToken() + "\"}"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(get("/v1/me").header("Authorization", "Bearer " + user.tokens().refreshToken()))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void aUserCannotListOrRevokeAnotherUsersSessions() throws Exception {
        User alice = api.verifiedUser("sessa");
        User bob = api.verifiedUser("sessb");
        mockMvc.perform(get("/v1/me/sessions").header("Authorization", alice.bearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.id == '" + bob.tokens().sessionId() + "')]").isEmpty());
        mockMvc.perform(delete("/v1/me/sessions/{id}", bob.tokens().sessionId())
                        .header("Authorization", alice.bearer()))
                .andExpect(status().isNotFound());
        mockMvc.perform(get("/v1/me").header("Authorization", bob.bearer())).andExpect(status().isOk());
    }


    @Test
    void signInChecksAPasswordHashEvenForAnUnknownEmailSoTimingDoesNotRevealAccounts() throws Exception {
        clearInvocations(passwordEncoder);
        mockMvc.perform(post("/v1/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"nobody-" + UUID.randomUUID() + "@example.test\","
                                + "\"password\":\"Some-password-2026\"}"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("INVALID_CREDENTIALS"));
        verify(passwordEncoder).matches(anyString(), anyString());
    }

    // ---- Sanctions are enforced on the route Spring MVC actually serves, not on the raw request text ----

    @Test
    void aMutedUserCannotPublishByEncodingTheRoute() throws Exception {
        User user = api.verifiedUser("muted");
        api.selectActivities(user, FOOTBALL);
        mute(user);
        String post = """
                {"activitySlug":"football","mode":"PLAYER_LFG","message":"hi","visibility":"PUBLIC","expiresAt":"%s"}
                """.formatted(Instant.now().plusSeconds(3600));
        for (String path : List.of("/v1/availability", "/v1/%61vailability", "/v1/avail%61bility")) {
            mockMvc.perform(post(URI.create(path)).header("Authorization", user.bearer())
                            .contentType(MediaType.APPLICATION_JSON).content(post))
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.code").value("ACCOUNT_MUTED"));
        }
        // A match result is text other players read, so a mute stops it too (checked before the match is looked up).
        mockMvc.perform(post("/v1/matches/{id}/result", UUID.randomUUID()).header("Authorization", user.bearer())
                        .contentType(MediaType.APPLICATION_JSON).content("{\"resultText\":\"2-1\"}"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("ACCOUNT_MUTED"));
        Integer posts = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM availability_posts WHERE user_id = ?", Integer.class, user.id());
        assertThat(posts).isZero();
    }

    @Test
    void aSuspendedUserCannotChangeAnythingByEncodingTheRoute() throws Exception {
        User user = api.verifiedUser("susp");
        suspend(user);
        for (String path : List.of("/v1/me/profile", "/v1/me/%70rofile")) {
            mockMvc.perform(patch(URI.create(path)).header("Authorization", user.bearer())
                            .contentType(MediaType.APPLICATION_JSON).content("{\"bio\":\"x\"}"))
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.code").value("ACCOUNT_SUSPENDED"));
        }
    }

    // ---- Account deletion: the password check cannot be used to guess the password ----

    @Test
    void theDeletionPasswordCheckIsRateLimited() throws Exception {
        User user = api.verifiedUser("guess");
        int rejected = 0;
        int limited = 0;
        for (int attempt = 0; attempt < 30; attempt++) {
            MvcResult result = mockMvc.perform(post("/v1/me/account-deletion")
                            .header("Authorization", user.bearer())
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"password\":\"Wrong-password-" + attempt + "\"}"))
                    .andReturn();
            int code = result.getResponse().getStatus();
            if (code == 403) {
                rejected++;
            } else if (code == 429) {
                limited++;
            }
        }
        assertThat(rejected).as("wrong passwords answered 403").isLessThan(30);
        assertThat(limited).as("later attempts are limited").isPositive();
        // Wrong guesses never started a deletion.
        mockMvc.perform(get("/v1/me/account-deletion").header("Authorization", user.bearer()))
                .andExpect(jsonPath("$.status").value("NONE"));
    }

    // ---- Input handling ----

    @Test
    void malformedIdsEnumsAndBodiesAnswer400WithoutLeakingInternals() throws Exception {
        User user = api.verifiedUser("input");
        String auth = user.bearer();
        List<MvcResult> results = List.of(
                mockMvc.perform(get("/v1/matches/not-a-uuid").header("Authorization", auth)).andReturn(),
                mockMvc.perform(get("/v1/matches").param("from", "yesterday").header("Authorization", auth))
                        .andReturn(),
                mockMvc.perform(get("/v1/ratings/leaderboard").param("activitySlug", FOOTBALL)
                        .param("subjectType", "ROBOT").header("Authorization", auth)).andReturn(),
                mockMvc.perform(get("/v1/admin/users").param("status", "WIZARD").header("Authorization", auth))
                        .andReturn(),
                mockMvc.perform(post("/v1/matches").header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"title\":")).andReturn(),
                mockMvc.perform(post("/v1/matches").header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON).content("[]")).andReturn(),
                mockMvc.perform(post("/v1/matches").header("Authorization", auth)
                        .contentType(MediaType.TEXT_PLAIN).content("hello")).andReturn(),
                mockMvc.perform(post("/v1/matches").header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"activitySlug\":\"football\",\"title\":\"t\",\"startAt\":\"2099-01-01T00:00:00Z\","
                                + "\"endAt\":\"2099-01-01T01:00:00Z\",\"maxPlayers\":-5,\"isAdmin\":true}"))
                        .andReturn());
        for (MvcResult result : results) {
            int code = result.getResponse().getStatus();
            String body = result.getResponse().getContentAsString();
            assertThat(code).as(body).isBetween(400, 415);
            assertThat(body).doesNotContain("Exception", "java.", "org.springframework", "at app.ekipa", "SELECT ");
            assertThat(body).contains("\"code\"");
        }
    }

    @Test
    void unicodeAndMarkupInTextFieldsIsStoredAsPlainTextAndNeverExecuted() throws Exception {
        User user = api.verifiedUser("text");
        String bio = "<script>alert(1)</script> '; DROP TABLE users; -- ‮ 😀";
        mockMvc.perform(patch("/v1/me/profile").header("Authorization", user.bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(java.util.Map.of("bio", bio))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.bio").value(bio));
        // The content type of every JSON answer is JSON, so a browser never renders the markup.
        MvcResult read = mockMvc.perform(get("/v1/me").header("Authorization", user.bearer())).andReturn();
        assertThat(read.getResponse().getContentType()).startsWith("application/json");
        assertThat(read.getResponse().getHeader("X-Content-Type-Options")).isEqualTo("nosniff");
        Integer users = jdbcTemplate.queryForObject("SELECT COUNT(*) FROM users", Integer.class);
        assertThat(users).isPositive();
    }

    @Test
    void hugeAndOutOfRangeValuesAreRefused() throws Exception {
        User user = api.verifiedUser("huge");
        api.selectActivities(user, FOOTBALL);
        Instant start = Instant.now().plus(2, ChronoUnit.DAYS);
        String template = """
                {"activitySlug":"football","title":"%s","description":"d","startAt":"%s","endAt":"%s","maxPlayers":%d}
                """;
        for (String body : List.of(
                template.formatted("t".repeat(121), start, start.plusSeconds(3600), 4),
                template.formatted("t", start, start.plusSeconds(3600), 0),
                template.formatted("t", start, start.plusSeconds(3600), -1),
                template.formatted("t", start, start.plusSeconds(3600), 65),
                template.formatted("t", start, start.plusSeconds(3600), Integer.MAX_VALUE),
                template.formatted("t", start, start.minusSeconds(60), 4))) {
            MvcResult result = mockMvc.perform(post("/v1/matches").header("Authorization", user.bearer())
                    .contentType(MediaType.APPLICATION_JSON).content(body)).andReturn();
            assertThat(result.getResponse().getStatus()).as(body).isIn(400, 422);
        }
        mockMvc.perform(post("/v1/matches").header("Authorization", user.bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(template.formatted("t", start, start.plusSeconds(3600), 4)
                                .replace("\"maxPlayers\":4", "\"maxPlayers\":99999999999999999999")))
                .andExpect(status().isBadRequest());
    }

    @Test
    void pagingLimitsAreBounded() throws Exception {
        User staff = api.verifiedUser("paging");
        api.grantRole(staff, "MODERATOR");
        for (String query : List.of("limit=-1", "limit=0", "limit=100000000", "offset=-5", "limit=abc")) {
            MvcResult result = mockMvc.perform(get("/v1/admin/users?" + query)
                    .header("Authorization", staff.bearer())).andReturn();
            int code = result.getResponse().getStatus();
            assertThat(code).as(query + " -> " + result.getResponse().getContentAsString()).isIn(200, 400);
            if (code == 200) {
                assertThat(objectMapper.readTree(result.getResponse().getContentAsString()).size())
                        .isLessThanOrEqualTo(200);
            }
        }
        for (String query : List.of("size=-1", "size=100000", "page=-1", "page=2147483647")) {
            MvcResult result = mockMvc.perform(get("/v1/venues?" + query)
                    .header("Authorization", staff.bearer())).andReturn();
            assertThat(result.getResponse().getStatus()).as(query).isIn(200, 400);
        }
    }

    // ---- Owner-only and role-only actions (IDOR) ----

    @Test
    void strangersCannotReadOrChangeAnotherPlayersMatchPostTeamOrTournament() throws Exception {
        User owner = api.verifiedUser("own");
        User stranger = api.verifiedUser("str");
        api.selectActivities(owner, FOOTBALL);
        api.selectActivities(stranger, FOOTBALL);
        UUID match = api.createMatch(owner, FOOTBALL, Instant.now().plus(2, ChronoUnit.DAYS));
        UUID post = api.createPost(owner, FOOTBALL);
        api.grantCreatorLicense(owner, FOOTBALL);
        UUID team = api.createTeam(owner, FOOTBALL, "Idor team " + UUID.randomUUID().toString().substring(0, 6));
        UUID tournament = api.createdId(post("/v1/tournaments"), owner, """
                {"activitySlug":"football","name":"Idor cup","format":"KNOCKOUT"}
                """);
        String auth = stranger.bearer();

        // Owner-only match actions answer 404 (the match is not theirs to know about) and change nothing.
        // The roster of an open, visible match is readable by any signed-in player, but never shows attendance.
        mockMvc.perform(get("/v1/matches/{id}/participants", match).header("Authorization", auth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.checkedInAt != null)]").isEmpty());
        mockMvc.perform(post("/v1/matches/{id}/cancel", match).header("Authorization", auth))
                .andExpect(status().isNotFound());
        mockMvc.perform(post("/v1/matches/{id}/participants/{p}/check-in", match, owner.id())
                        .header("Authorization", auth))
                .andExpect(status().isNotFound());
        mockMvc.perform(post("/v1/matches/{id}/result", match).header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"resultText\":\"2-0\"}"))
                .andExpect(status().isNotFound());
        mockMvc.perform(post("/v1/matches/{id}/invitations", match).header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"userId\":\"" + owner.id() + "\"}"))
                .andExpect(status().is4xxClientError());
        String status = jdbcTemplate.queryForObject(
                "SELECT status FROM matches WHERE id = ?", String.class, match);
        assertThat(status).isEqualTo("OPEN");

        // Posts.
        mockMvc.perform(patch("/v1/availability/{id}", post).header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"message\":\"hijacked\"}"))
                .andExpect(status().isNotFound());
        assertThat(jdbcTemplate.queryForObject(
                "SELECT message FROM availability_posts WHERE id = ?", String.class, post))
                .isEqualTo("Looking for a game");

        // Teams.
        mockMvc.perform(delete("/v1/teams/{id}", team).header("Authorization", auth))
                .andExpect(status().isNotFound());
        mockMvc.perform(get("/v1/teams/{id}/members", team).header("Authorization", auth))
                .andExpect(status().isNotFound());
        mockMvc.perform(post("/v1/teams/{id}/members/{m}/role", team, owner.id()).header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"role\":\"MEMBER\"}"))
                .andExpect(status().isNotFound());
        mockMvc.perform(delete("/v1/teams/{id}/members/{m}", team, owner.id()).header("Authorization", auth))
                .andExpect(status().isNotFound());
        mockMvc.perform(post("/v1/teams/{id}/leave", team).header("Authorization", auth))
                .andExpect(status().isNotFound());
        mockMvc.perform(post("/v1/teams/{id}/invitations", team).header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"userId\":\"" + stranger.id() + "\"}"))
                .andExpect(status().is4xxClientError());
        assertThat(jdbcTemplate.queryForObject(
                "SELECT status FROM official_teams WHERE id = ?", String.class, team)).isNotEqualTo("ARCHIVED");

        // Tournaments: only the organiser starts, and only officials submit results.
        mockMvc.perform(post("/v1/tournaments/{id}/start", tournament).header("Authorization", auth))
                .andExpect(status().isForbidden());
        mockMvc.perform(post("/v1/tournaments/{id}/teams", tournament).header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"teamId\":\"" + team + "\"}"))
                .andExpect(status().is4xxClientError());
        UUID fixture = UUID.randomUUID();
        mockMvc.perform(post("/v1/tournaments/{id}/fixtures/{f}/result", tournament, fixture)
                        .header("Authorization", auth).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"homeScore\":9,\"awayScore\":0}"))
                .andExpect(status().isNotFound());
        mockMvc.perform(put("/v1/tournaments/{id}/fixtures/{f}/referee", tournament, fixture)
                        .header("Authorization", auth).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"userId\":\"" + stranger.id() + "\"}"))
                .andExpect(status().is4xxClientError());
    }

    @Test
    void nonStaffCannotUseAdminModerationOrSeasonEndpoints() throws Exception {
        User player = api.verifiedUser("nonstaff");
        User moderator = api.verifiedUser("modonly");
        api.grantRole(moderator, "MODERATOR");
        UUID any = UUID.randomUUID();
        // A moderator is not a super admin: licence and season management stay closed to them.
        for (User caller : List.of(player, moderator)) {
            mockMvc.perform(get("/v1/admin/team-creator-licenses").header("Authorization", caller.bearer()))
                    .andExpect(status().isForbidden());
            mockMvc.perform(post("/v1/admin/seasons").header("Authorization", caller.bearer())
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"activitySlug\":\"football\",\"name\":\"Rogue season\"}"))
                    .andExpect(status().isForbidden());
            mockMvc.perform(post("/v1/admin/seasons/{id}/end", any).header("Authorization", caller.bearer()))
                    .andExpect(status().isForbidden());
        }
        for (String path : List.of("/v1/admin/dashboard", "/v1/admin/users", "/v1/admin/content/posts",
                "/v1/admin/matches", "/v1/admin/tournaments", "/v1/moderation/reports", "/v1/moderation/appeals")) {
            mockMvc.perform(get(path).header("Authorization", player.bearer())).andExpect(status().isForbidden());
        }
    }


    // ---- Invitations, reports and appeals belong to the people they were made for ----

    @Test
    void invitationsAnswerOnlyToTheirInviteeAndCancelOnlyByTheirInviter() throws Exception {
        User alice = api.verifiedUser("inva");
        User bob = api.verifiedUser("invb");
        User mallory = api.verifiedUser("invm");
        for (User user : List.of(alice, bob, mallory)) {
            api.selectActivities(user, FOOTBALL);
        }
        api.makeFriends(alice, bob);
        api.makeFriends(alice, mallory);
        String bobBody = "{\"userId\":\"" + bob.id() + "\"}";

        UUID match = api.createMatch(alice, FOOTBALL, Instant.now().plus(2, ChronoUnit.DAYS));
        UUID matchInvitation = api.createdId(post("/v1/matches/{id}/invitations", match), alice, bobBody);
        UUID post = api.createPost(alice, FOOTBALL);
        UUID postInvitation = api.createdId(post("/v1/availability/{id}/invite", post), alice, bobBody);
        api.grantCreatorLicense(alice, FOOTBALL);
        UUID team = api.createTeam(alice, FOOTBALL, "Invite team " + UUID.randomUUID().toString().substring(0, 6));
        UUID teamInvitation = api.createdId(post("/v1/teams/{id}/invitations", team), alice, bobBody);

        for (String[] route : new String[][] {
                {"/v1/matches/invitations/", matchInvitation.toString()},
                {"/v1/availability/invitations/", postInvitation.toString()},
                {"/v1/teams/invitations/", teamInvitation.toString()}}) {
            // A third person (even a friend of the inviter) and the inviter cannot answer for the invitee ...
            for (User caller : List.of(mallory, alice)) {
                mockMvc.perform(post(route[0] + route[1] + "/accept").header("Authorization", caller.bearer()))
                        .andExpect(status().isNotFound());
                mockMvc.perform(post(route[0] + route[1] + "/decline").header("Authorization", caller.bearer()))
                        .andExpect(status().isNotFound());
            }
            // ... and the invitee and a third person cannot withdraw the inviter's invitation.
            for (User caller : List.of(mallory, bob)) {
                mockMvc.perform(post(route[0] + route[1] + "/cancel").header("Authorization", caller.bearer()))
                        .andExpect(status().isNotFound());
            }
        }
        assertThat(jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM match_participants WHERE match_id = ? AND user_id = ?",
                Integer.class, match, mallory.id())).isZero();
        assertThat(jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM official_team_memberships WHERE team_id = ? AND user_id = ?",
                Integer.class, team, mallory.id())).isZero();
        // Another person's invitations never show up in the list.
        mockMvc.perform(get("/v1/matches/invitations").header("Authorization", mallory.bearer()))
                .andExpect(jsonPath("$").isEmpty());
        mockMvc.perform(get("/v1/teams/invitations").header("Authorization", mallory.bearer()))
                .andExpect(jsonPath("$").isEmpty());
        mockMvc.perform(get("/v1/availability/invitations").header("Authorization", mallory.bearer()))
                .andExpect(jsonPath("$").isEmpty());
    }

    @Test
    void teamMatchesAreInvisibleAndUnactionableForOutsiders() throws Exception {
        User outsider = api.verifiedUser("tmout");
        UUID any = UUID.randomUUID();
        for (String[] route : new String[][] {
                {"GET", "/v1/team-matches/" + any},
                {"POST", "/v1/team-matches/" + any + "/accept"},
                {"POST", "/v1/team-matches/" + any + "/decline"},
                {"POST", "/v1/team-matches/" + any + "/cancel"},
                {"POST", "/v1/team-matches/" + any + "/check-in-token"},
                {"POST", "/v1/team-matches/" + any + "/roster/" + outsider.id() + "/check-in"}}) {
            MvcResult result = mockMvc.perform(builder(route[0], route[1]).header("Authorization", outsider.bearer())
                    .contentType(MediaType.APPLICATION_JSON).content("{}")).andReturn();
            assertThat(result.getResponse().getStatus()).as(route[0] + " " + route[1]).isIn(403, 404);
        }
        mockMvc.perform(get("/v1/team-matches").header("Authorization", outsider.bearer()))
                .andExpect(jsonPath("$").isEmpty());
    }

    @Test
    void reportsAndAppealsStayWithTheirOwnersAndTargetsMustExist() throws Exception {
        User reporter = api.verifiedUser("rep");
        User target = api.verifiedUser("tgt");
        User other = api.verifiedUser("oth");
        for (String targetType : List.of("USER", "POST", "MATCH", "TEAM")) {
            mockMvc.perform(post("/v1/reports").header("Authorization", reporter.bearer())
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"targetType\":\"" + targetType + "\",\"targetId\":\""
                                    + UUID.randomUUID() + "\",\"reasonCode\":\"SPAM\"}"))
                    .andExpect(status().isNotFound());
        }
        mockMvc.perform(post("/v1/reports").header("Authorization", reporter.bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"targetType\":\"USER\",\"targetId\":\"" + reporter.id()
                                + "\",\"reasonCode\":\"SPAM\"}"))
                .andExpect(status().isUnprocessableEntity());
        // A decision about someone else cannot be appealed, and looks the same as a missing one.
        suspend(target);
        UUID action = jdbcTemplate.queryForObject(
                "SELECT id FROM moderation_actions WHERE target_user_id = ?", UUID.class, target.id());
        mockMvc.perform(post("/v1/me/moderation/decisions/{id}/appeal", action)
                        .header("Authorization", other.bearer()).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"message\":\"This was not even about me, lift it.\"}"))
                .andExpect(status().isNotFound());
        mockMvc.perform(get("/v1/me/moderation").header("Authorization", other.bearer()))
                .andExpect(jsonPath("$.decisions").isEmpty());
    }

    @Test
    void aSuspendedPlayerCanStillReachTheirSafetyAndPrivacyRoutesButNothingElse() throws Exception {
        User user = api.verifiedUser("suspok");
        suspend(user);
        mockMvc.perform(post("/v1/blocks").header("Authorization", user.bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"userId\":\"" + UUID.randomUUID() + "\"}"))
                .andExpect(status().isNotFound());
        mockMvc.perform(post("/v1/matches").header("Authorization", user.bearer())
                        .contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/v1/me").header("Authorization", user.bearer())).andExpect(status().isOk());
    }


    @Test
    void noRouteAnswers5xxForUnknownIdsOrNonsenseBodies() throws Exception {
        User player = api.verifiedUser("fuzz");
        User staff = api.verifiedUser("fuzzstaff");
        api.grantRole(staff, "SUPER_ADMIN");
        api.selectActivities(player, FOOTBALL);
        String id = UUID.randomUUID().toString();
        String other = UUID.randomUUID().toString();
        List<String> bodies = List.of(
                "{}",
                "{\"userId\":\"" + other + "\"}",
                "{\"teamId\":\"" + other + "\"}",
                "{\"activitySlug\":\"nope\",\"name\":\"abc\",\"format\":\"KNOCKOUT\"}",
                "{\"activitySlug\":null,\"name\":null,\"mode\":null,\"visibility\":null}",
                "{\"homeScore\":-1,\"awayScore\":1000,\"reason\":\"" + "x".repeat(600) + "\"}",
                "{\"startAt\":\"0000-01-01T00:00:00Z\",\"endAt\":\"+999999999-12-31T23:59:59Z\"}",
                "{\"startAt\":1e400,\"maxPlayers\":1.5}",
                "{\"role\":\"OWNER\",\"reason\":\"long enough reason\",\"durationHours\":99999999}",
                "{\"password\":\"" + "p".repeat(200) + "\",\"email\":\"" + "e".repeat(400) + "@x.test\"}",
                "{\"token\":\"" + "t".repeat(5000) + "\",\"resultText\":\"\\ud800\"}");
        List<String[]> routes = List.of(
                new String[] {"POST", "/v1/matches"},
                new String[] {"POST", "/v1/matches/" + id + "/invitations"},
                new String[] {"POST", "/v1/matches/" + id + "/result"},
                new String[] {"POST", "/v1/availability"},
                new String[] {"PATCH", "/v1/availability/" + id},
                new String[] {"POST", "/v1/availability/" + id + "/invite"},
                new String[] {"POST", "/v1/casual-squads"},
                new String[] {"POST", "/v1/teams"},
                new String[] {"POST", "/v1/teams/" + id + "/invitations"},
                new String[] {"POST", "/v1/teams/" + id + "/members/" + other + "/role"},
                new String[] {"POST", "/v1/teams/" + id + "/availability"},
                new String[] {"PATCH", "/v1/teams/availability/" + id},
                new String[] {"POST", "/v1/team-matches"},
                new String[] {"PUT", "/v1/team-matches/" + id + "/referee"},
                new String[] {"POST", "/v1/team-matches/" + id + "/check-in/qr"},
                new String[] {"POST", "/v1/team-matches/" + id + "/no-show-reports"},
                new String[] {"POST", "/v1/tournaments"},
                new String[] {"POST", "/v1/tournaments/" + id + "/teams"},
                new String[] {"PUT", "/v1/tournaments/" + id + "/fixtures/" + other + "/referee"},
                new String[] {"POST", "/v1/tournaments/" + id + "/fixtures/" + other + "/result"},
                new String[] {"POST", "/v1/tournaments/" + id + "/fixtures/" + other + "/result/dispute"},
                new String[] {"POST", "/v1/tournaments/" + id + "/fixtures/" + other + "/result/dispute/resolve"},
                new String[] {"POST", "/v1/tournaments/" + id + "/fixtures/" + other + "/result/dispute/reject"},
                new String[] {"PATCH", "/v1/me/profile"},
                new String[] {"PUT", "/v1/me/activities"},
                new String[] {"POST", "/v1/friends/requests"},
                new String[] {"POST", "/v1/blocks"},
                new String[] {"POST", "/v1/reports"},
                new String[] {"POST", "/v1/me/moderation/decisions/" + id + "/appeal"},
                new String[] {"POST", "/v1/me/steam/link"},
                new String[] {"POST", "/v1/me/identity-verification"},
                new String[] {"POST", "/v1/auth/register"},
                new String[] {"POST", "/v1/auth/login"},
                new String[] {"POST", "/v1/auth/refresh"},
                new String[] {"POST", "/v1/auth/forgot-password"},
                new String[] {"POST", "/v1/auth/reset-password"},
                new String[] {"POST", "/v1/auth/verify-email"},
                new String[] {"POST", "/v1/auth/phone/start"},
                new String[] {"POST", "/v1/auth/phone/verify"},
                new String[] {"POST", "/v1/admin/users/" + id + "/suspend"},
                new String[] {"POST", "/v1/admin/users/" + id + "/restore"},
                new String[] {"POST", "/v1/admin/content/posts/" + id + "/remove"},
                new String[] {"POST", "/v1/admin/matches/" + id + "/cancel"},
                new String[] {"POST", "/v1/admin/tournaments/" + id + "/cancel"},
                new String[] {"POST", "/v1/admin/seasons"},
                new String[] {"POST", "/v1/admin/seasons/" + id + "/end"},
                new String[] {"POST", "/v1/admin/team-creator-licenses"},
                new String[] {"POST", "/v1/admin/team-creator-licenses/" + id + "/revoke"},
                new String[] {"POST", "/v1/moderation/reports/" + id + "/actions"},
                new String[] {"POST", "/v1/moderation/appeals/" + id + "/decision"});
        for (User caller : List.of(player, staff)) {
            for (String[] route : routes) {
                for (String body : bodies) {
                    MvcResult result = mockMvc.perform(builder(route[0], route[1])
                            .header("Authorization", caller.bearer())
                            .contentType(MediaType.APPLICATION_JSON).content(body)).andReturn();
                    // 503 with an UNAVAILABLE or NOT_CONFIGURED code is a provider that is switched off, by design.
                    int code = result.getResponse().getStatus();
                    String answer = result.getResponse().getContentAsString();
                    assertThat(code < 500 || (code == 503 && (answer.contains("UNAVAILABLE")
                            || answer.contains("NOT_CONFIGURED"))))
                            .as("%s %s body=%s -> %s", route[0], route[1],
                                    body.substring(0, Math.min(60, body.length())), answer)
                            .isTrue();
                }
            }
        }
        for (String path : List.of("/v1/admin/users/" + id, "/v1/admin/content/posts/" + id,
                "/v1/admin/matches/" + id, "/v1/admin/tournaments/" + id, "/v1/moderation/reports/" + id,
                "/v1/tournaments/" + id, "/v1/matches/" + id, "/v1/team-matches/" + id,
                "/v1/teams/" + id + "/members", "/v1/activities/%F0%9F%98%80",
                "/v1/search?q=%25%25", "/v1/search?q=_", "/v1/players/search?q=%5C%5C",
                "/v1/availability?activity=" + "x".repeat(300), "/v1/casual-squads?activitySlug=nope",
                "/v1/teams?q=%00%00", "/v1/venues?city=%25")) {
            MvcResult result = mockMvc.perform(get(path).header("Authorization", staff.bearer())).andReturn();
            assertThat(result.getResponse().getStatus())
                    .as("GET %s -> %s", path, result.getResponse().getContentAsString()).isLessThan(500);
        }
    }

    // ---- Helpers ----

    private MockHttpServletRequestBuilder builder(String method, String path) {
        return switch (method) {
            case "GET" -> get(path);
            case "POST" -> post(path);
            case "PUT" -> put(path);
            case "PATCH" -> patch(path);
            case "DELETE" -> delete(path);
            default -> throw new IllegalArgumentException(method);
        };
    }

    private void mute(User user) {
        sanction(user, "MUTE");
    }

    private void suspend(User user) {
        sanction(user, "SUSPEND");
    }

    private void sanction(User user, String type) {
        UUID actionId = UUID.randomUUID();
        Instant now = Instant.now();
        UUID actor = jdbcTemplate.queryForObject("SELECT id FROM users LIMIT 1", UUID.class);
        jdbcTemplate.update("""
                INSERT INTO moderation_actions
                    (id, report_id, appeal_id, actor_user_id, target_user_id, action, reason, sanction_ends_at,
                     occurred_at)
                VALUES (?, NULL, NULL, ?, ?, ?, 'test sanction', ?, ?)
                """, actionId, actor, user.id(), type, Timestamp.from(now.plusSeconds(3600)), Timestamp.from(now));
        jdbcTemplate.update("""
                INSERT INTO user_sanctions (id, user_id, action_id, sanction_type, starts_at, ends_at)
                VALUES (?, ?, ?, ?, ?, ?)
                """, UUID.randomUUID(), user.id(), actionId, type, Timestamp.from(now.minusSeconds(1)),
                Timestamp.from(now.plusSeconds(3600)));
    }
}
