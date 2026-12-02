package app.ekipa.api.block;

import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.not;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import app.ekipa.api.support.TestApi;
import app.ekipa.api.support.TestApi.User;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.UUID;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/**
 * AC-09 / AC-11: once either of two users blocks the other, each is hidden from the other and cannot
 * interact with the other in search, posts, invitations, matches, squads and teams.
 *
 * <p>Alice owns content (an availability post, a match, a casual squad, an official team and its
 * availability) and has invited Bob to it before the block. Bob owns an availability post. Both are
 * members of Carol's team. The same checks run twice: once when Alice blocks Bob, once when Bob blocks Alice.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class BlockEverywhereControllerTest {
    private static final String FOOTBALL = "football";
    private static final String BASKETBALL = "basketball";

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private JdbcTemplate jdbcTemplate;

    private TestApi api;

    @ParameterizedTest(name = "alice blocks bob = {0}")
    @ValueSource(booleans = {true, false})
    void blockedUsersAreHiddenFromEachOtherAndCannotInteract(boolean aliceBlocksBob) throws Exception {
        api = new TestApi(mockMvc, objectMapper, jdbcTemplate);
        String marker = "blk" + UUID.randomUUID().toString().substring(0, 8);
        User alice = api.verifiedUser("alice");
        User bob = api.verifiedUser("bob");
        User carol = api.verifiedUser("carol");
        for (User user : new User[] {alice, bob, carol}) {
            api.selectActivities(user, FOOTBALL, BASKETBALL);
        }
        api.makeFriends(alice, bob);

        // Alice's content, and invitations from Alice to Bob, all created before the block.
        UUID alicePost = createAvailability(alice, marker + " alice post");
        UUID bobPost = createAvailability(bob, marker + " bob post");
        UUID postInvitation = api.createdId(post("/v1/availability/{id}/invite", alicePost), alice,
                userIdBody(bob));
        Instant start = Instant.now().plus(2, ChronoUnit.DAYS).truncatedTo(ChronoUnit.SECONDS);
        UUID match = api.createdId(post("/v1/matches"), alice, """
                {"activitySlug":"%s","title":"%s match","description":"Friendly","startAt":"%s","endAt":"%s",
                 "maxPlayers":10}
                """.formatted(FOOTBALL, marker, start, start.plus(90, ChronoUnit.MINUTES)));
        UUID matchInvitation = api.createdId(post("/v1/matches/{id}/invitations", match), alice, userIdBody(bob));
        UUID squad = api.createdId(post("/v1/casual-squads"), alice, """
                {"activitySlug":"%s","formatCode":"5v5","name":"%s squad","description":"Casual","maxMembers":5}
                """.formatted(FOOTBALL, marker));
        api.grantCreatorLicense(alice, FOOTBALL);
        UUID aliceTeam = api.createTeam(alice, FOOTBALL, marker + " team");
        UUID teamInvitation = api.createdId(post("/v1/teams/{id}/invitations", aliceTeam), alice, userIdBody(bob));
        api.createdId(post("/v1/teams/{id}/availability", aliceTeam), alice,
                "{\"mode\":\"TEAM_LFO\",\"expiresAt\":\"" + Instant.now().plus(1, ChronoUnit.DAYS) + "\"}");
        // Carol's basketball team has both Alice and Bob as members.
        api.grantCreatorLicense(carol, BASKETBALL);
        UUID carolTeam = api.createTeam(carol, BASKETBALL, marker + " carol");
        api.addTeamMember(carolTeam, carol, alice);
        api.addTeamMember(carolTeam, carol, bob);

        // Before the block Bob can see all of it, so the checks below are meaningful.
        assertBobSeesAlice(bob, alice, marker, alicePost, match, squad, aliceTeam, true);
        assertVisible(alice, "/v1/availability", "$[*].id", bobPost, true);
        assertVisible(alice, "/v1/teams/" + carolTeam + "/members", "$[*].userId", bob.id(), true);

        User blocker = aliceBlocksBob ? alice : bob;
        User blocked = aliceBlocksBob ? bob : alice;
        perform(post("/v1/blocks"), blocker, userIdBody(blocked)).andExpect(status().isNoContent());

        // Hidden: Bob no longer sees Alice or anything she owns ...
        assertBobSeesAlice(bob, alice, marker, alicePost, match, squad, aliceTeam, false);
        assertVisible(bob, "/v1/availability/invitations", "$[*].id", postInvitation, false);
        assertVisible(bob, "/v1/matches/invitations", "$[*].id", matchInvitation, false);
        assertVisible(bob, "/v1/teams/invitations", "$[*].id", teamInvitation, false);
        assertVisible(bob, "/v1/teams/" + carolTeam + "/members", "$[*].userId", alice.id(), false);
        // ... and Alice no longer sees Bob.
        assertVisible(alice, "/v1/players/search?q=" + bob.username(), "$[*].id", bob.id(), false);
        assertVisible(alice, "/v1/availability", "$[*].id", bobPost, false);
        assertVisible(alice, "/v1/availability/invitations", "$[*].id", postInvitation, false);
        assertVisible(alice, "/v1/matches/invitations", "$[*].id", matchInvitation, false);
        assertVisible(alice, "/v1/teams/invitations", "$[*].id", teamInvitation, false);
        assertVisible(alice, "/v1/teams/" + carolTeam + "/members", "$[*].userId", bob.id(), false);
        // Carol is not part of the block and still sees both members.
        assertVisible(carol, "/v1/teams/" + carolTeam + "/members", "$[*].userId", alice.id(), true);
        assertVisible(carol, "/v1/teams/" + carolTeam + "/members", "$[*].userId", bob.id(), true);

        // No interaction: invitations made before the block can no longer be accepted ...
        perform(post("/v1/availability/invitations/{id}/accept", postInvitation), bob, "")
                .andExpect(status().is4xxClientError());
        perform(post("/v1/matches/invitations/{id}/accept", matchInvitation), bob, "")
                .andExpect(status().is4xxClientError());
        perform(post("/v1/teams/invitations/{id}/accept", teamInvitation), bob, "")
                .andExpect(status().is4xxClientError());
        // ... Bob cannot join Alice's match or squad, or view her team's roster ...
        perform(post("/v1/matches/{id}/join", match), bob, "").andExpect(status().isNotFound());
        perform(post("/v1/casual-squads/{id}/join", squad), bob, "").andExpect(status().isNotFound());
        perform(get("/v1/teams/{id}/members", aliceTeam), bob, "").andExpect(status().isNotFound());
        // ... and neither can send new friend requests or invitations to the other.
        perform(post("/v1/friends/requests"), bob, userIdBody(alice)).andExpect(status().isNotFound());
        perform(post("/v1/friends/requests"), alice, userIdBody(bob)).andExpect(status().isNotFound());
        perform(post("/v1/availability/{id}/invite", alicePost), alice, userIdBody(bob))
                .andExpect(status().is4xxClientError());
        perform(post("/v1/matches/{id}/invitations", match), alice, userIdBody(bob))
                .andExpect(status().is4xxClientError());
        perform(post("/v1/teams/{id}/invitations", aliceTeam), alice, userIdBody(bob))
                .andExpect(status().isForbidden());

        assertEquals(0, count("SELECT COUNT(*) FROM match_participants WHERE match_id = ? AND user_id = ?",
                match, bob.id()));
        assertEquals(0, count("SELECT COUNT(*) FROM casual_squad_members WHERE squad_id = ? AND user_id = ?",
                squad, bob.id()));
        assertEquals(0, count("SELECT COUNT(*) FROM official_team_memberships WHERE team_id = ? AND user_id = ?",
                aliceTeam, bob.id()));
        assertEquals(0, count("SELECT COUNT(*) FROM availability_invitations WHERE id = ? AND status = 'ACCEPTED'",
                postInvitation));
        assertEquals(0, count("SELECT COUNT(*) FROM friendships WHERE low_user_id IN (?, ?) AND high_user_id IN (?, ?)",
                alice.id(), bob.id(), alice.id(), bob.id()));
    }

    @ParameterizedTest(name = "owner blocks invitee = {0}")
    @ValueSource(booleans = {true, false})
    void captainCannotInviteOrAddSomeoneBlockedWithTheTeamOwner(boolean ownerBlocks) throws Exception {
        api = new TestApi(mockMvc, objectMapper, jdbcTemplate);
        User owner = api.verifiedUser("owner");
        User captain = api.verifiedUser("captain");
        User invitee = api.verifiedUser("invitee");
        for (User user : new User[] {owner, captain, invitee}) {
            api.selectActivities(user, FOOTBALL);
        }
        api.grantCreatorLicense(owner, FOOTBALL);
        UUID team = api.createTeam(owner, FOOTBALL, "Captained " + UUID.randomUUID().toString().substring(0, 8));
        api.addTeamMember(team, owner, captain);
        perform(post("/v1/teams/{id}/members/{memberId}/role", team, captain.id()), owner, "{\"role\":\"CAPTAIN\"}")
                .andExpect(status().isNoContent());
        UUID pending = api.createdId(post("/v1/teams/{id}/invitations", team), captain, userIdBody(invitee));

        if (ownerBlocks) {
            perform(post("/v1/blocks"), owner, userIdBody(invitee)).andExpect(status().isNoContent());
        } else {
            perform(post("/v1/blocks"), invitee, userIdBody(owner)).andExpect(status().isNoContent());
        }

        assertVisible(invitee, "/v1/teams/invitations", "$[*].id", pending, false);
        perform(post("/v1/teams/invitations/{id}/accept", pending), invitee, "").andExpect(status().isNotFound());
        perform(post("/v1/teams/{id}/invitations", team), captain, userIdBody(invitee))
                .andExpect(status().isForbidden());
        assertEquals(0, count("SELECT COUNT(*) FROM official_team_memberships WHERE team_id = ? AND user_id = ?",
                team, invitee.id()));
    }

    private void assertBobSeesAlice(
            User bob, User alice, String marker, UUID alicePost, UUID match, UUID squad, UUID team, boolean visible)
            throws Exception {
        assertVisible(bob, "/v1/players/search?q=" + alice.username(), "$[*].id", alice.id(), visible);
        assertVisible(bob, "/v1/availability", "$[*].id", alicePost, visible);
        assertVisible(bob, "/v1/matches?q=" + marker, "$[*].id", match, visible);
        assertVisible(bob, "/v1/casual-squads?q=" + marker, "$[*].id", squad, visible);
        assertVisible(bob, "/v1/teams?q=" + marker, "$[*].id", team, visible);
        assertVisible(bob, "/v1/teams/availability?team=" + team, "$[*].teamId", team, visible);

        ResultActions unified = perform(get("/v1/search").param("q", marker), bob, "").andExpect(status().isOk());
        for (UUID id : new UUID[] {alicePost, match, team}) {
            unified.andExpect(jsonPath("$[*].id", visible ? hasItem(id.toString()) : not(hasItem(id.toString()))));
        }
        perform(get("/v1/search").param("q", alice.username()).param("type", "PLAYER"), bob, "")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(visible ? 1 : 0)));
        perform(get("/v1/matches/{id}", match), bob, "")
                .andExpect(visible ? status().isOk() : status().isNotFound());
    }

    private void assertVisible(User viewer, String url, String path, UUID id, boolean visible) throws Exception {
        perform(get(url), viewer, "")
                .andExpect(status().isOk())
                .andExpect(jsonPath(path, visible ? hasItem(id.toString()) : not(hasItem(id.toString()))));
    }

    private UUID createAvailability(User owner, String message) throws Exception {
        return api.createdId(post("/v1/availability"), owner, """
                {"activitySlug":"%s","mode":"INDIVIDUAL_LTP","message":"%s","visibility":"PUBLIC","expiresAt":"%s"}
                """.formatted(FOOTBALL, message, Instant.now().plus(1, ChronoUnit.DAYS)));
    }

    private ResultActions perform(MockHttpServletRequestBuilder request, User user, String body) throws Exception {
        request.header("Authorization", user.bearer());
        if (!body.isEmpty()) {
            request.contentType(MediaType.APPLICATION_JSON).content(body);
        }
        return mockMvc.perform(request);
    }

    private int count(String sql, Object... args) {
        Integer value = jdbcTemplate.queryForObject(sql, Integer.class, args);
        return value == null ? 0 : value;
    }

    private static String userIdBody(User user) {
        return "{\"userId\":\"" + user.id() + "\"}";
    }
}
