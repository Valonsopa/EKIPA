package app.ekipa.api.team;

import static org.hamcrest.Matchers.hasSize;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import app.ekipa.api.support.TestApi;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class TeamAvailabilityControllerTest {
    private static final String ACTIVITY = "football";

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private JdbcTemplate jdbcTemplate;

    private TestApi api;
    private TestApi.User owner;
    private TestApi.User captain;
    private TestApi.User member;
    private TestApi.User outsider;
    private UUID teamId;
    private String teamName;

    @BeforeEach
    void setUp() throws Exception {
        api = new TestApi(mockMvc, objectMapper, jdbcTemplate);
        owner = api.verifiedUser("ta_owner");
        captain = api.verifiedUser("ta_captain");
        member = api.verifiedUser("ta_member");
        outsider = api.verifiedUser("ta_outsider");
        api.selectActivities(owner, ACTIVITY);
        api.grantCreatorLicense(owner, ACTIVITY);
        teamName = "Avail " + UUID.randomUUID().toString().substring(0, 8);
        teamId = api.createTeam(owner, ACTIVITY, teamName);
        api.addTeamMember(teamId, owner, captain);
        api.addTeamMember(teamId, owner, member);
        mockMvc.perform(post("/v1/teams/{id}/members/{memberId}/role", teamId, captain.id())
                        .header("Authorization", owner.bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"role\":\"CAPTAIN\"}"))
                .andExpect(status().isNoContent());
    }

    @Test
    void ownerCreatesAvailabilityAndOthersCanListAndFilterIt() throws Exception {
        String city = "City" + UUID.randomUUID().toString().substring(0, 6);
        Instant from = Instant.now().plus(2, ChronoUnit.HOURS).truncatedTo(ChronoUnit.SECONDS);
        send(post("/v1/teams/{id}/availability", teamId), owner, """
                {"mode":"TEAM_LFO","formatCode":"5v5","city":"%s","message":"Looking for a friendly",
                 "availableFrom":"%s","availableUntil":"%s","expiresAt":"%s"}
                """.formatted(city, from, from.plus(2, ChronoUnit.HOURS), Instant.now().plus(1, ChronoUnit.DAYS)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.teamId").value(teamId.toString()))
                .andExpect(jsonPath("$.teamName").value(teamName))
                .andExpect(jsonPath("$.ownerUsername").value(owner.username()))
                .andExpect(jsonPath("$.activitySlug").value(ACTIVITY))
                .andExpect(jsonPath("$.memberCount").value(3))
                .andExpect(jsonPath("$.mode").value("TEAM_LFO"))
                .andExpect(jsonPath("$.formatCode").value("5v5"))
                .andExpect(jsonPath("$.city").value(city))
                .andExpect(jsonPath("$.status").value("OPEN"))
                .andExpect(jsonPath("$.availableFrom").value(from.toString()))
                .andExpect(jsonPath("$.viewerStatus").value("OWNER"));

        list(outsider, "city", city.toUpperCase(), "activity", ACTIVITY, "mode", "TEAM_LFO", "locale", "en")
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].teamName").value(teamName))
                .andExpect(jsonPath("$[0].activityName").value("Football"))
                .andExpect(jsonPath("$[0].message").value("Looking for a friendly"))
                .andExpect(jsonPath("$[0].viewerStatus").value("NONE"));
        list(outsider, "team", teamId.toString())
                .andExpect(jsonPath("$", hasSize(1)));
        list(outsider, "city", city, "mode", "TEAM_LTP").andExpect(jsonPath("$", hasSize(0)));
        list(outsider, "city", city, "activity", "basketball").andExpect(jsonPath("$", hasSize(0)));
        list(member, "team", teamId.toString())
                .andExpect(jsonPath("$[0].viewerStatus").value("MEMBER"));

        mockMvc.perform(get("/v1/search").param("q", teamName).param("type", "TEAM")
                        .header("Authorization", outsider.bearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].mode").value("TEAM_LFO"));
    }

    @Test
    void onlyOwnersAndCaptainsManageOneOpenAvailabilityPerTeam() throws Exception {
        send(post("/v1/teams/{id}/availability", teamId), member, create("TEAM_LTP"))
                .andExpect(status().isForbidden());
        send(post("/v1/teams/{id}/availability", teamId), outsider, create("TEAM_LTP"))
                .andExpect(status().isNotFound());
        send(post("/v1/teams/{id}/availability", UUID.randomUUID()), owner, create("TEAM_LTP"))
                .andExpect(status().isNotFound());

        UUID availabilityId = api.createdId(post("/v1/teams/{id}/availability", teamId), captain, create("TEAM_LTP"));
        send(post("/v1/teams/{id}/availability", teamId), owner, create("TEAM_LFO"))
                .andExpect(status().isConflict());

        send(patch("/v1/teams/availability/{id}", availabilityId), member, "{\"message\":\"Hijack\"}")
                .andExpect(status().isForbidden());
        send(patch("/v1/teams/availability/{id}", availabilityId), outsider, "{\"message\":\"Hijack\"}")
                .andExpect(status().isNotFound());
        send(patch("/v1/teams/availability/{id}", UUID.randomUUID()), owner, "{\"message\":\"Nope\"}")
                .andExpect(status().isNotFound());
        assertEquals(1, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM team_availability WHERE team_id = ?", Integer.class, teamId));
    }

    @Test
    void updatesChangeFieldsCloseAndReopen() throws Exception {
        UUID availabilityId = api.createdId(post("/v1/teams/{id}/availability", teamId), owner, create("TEAM_LTP"));
        Instant newExpiry = Instant.now().plus(3, ChronoUnit.DAYS).truncatedTo(ChronoUnit.SECONDS);

        send(patch("/v1/teams/availability/{id}", availabilityId), captain, """
                {"mode":"TEAM_LFO","message":"Evening games","city":"Skopje","expiresAt":"%s"}
                """.formatted(newExpiry))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.mode").value("TEAM_LFO"))
                .andExpect(jsonPath("$.message").value("Evening games"))
                .andExpect(jsonPath("$.city").value("Skopje"))
                .andExpect(jsonPath("$.expiresAt").value(newExpiry.toString()))
                .andExpect(jsonPath("$.viewerStatus").value("CAPTAIN"));
        list(outsider, "team", teamId.toString())
                .andExpect(jsonPath("$[0].message").value("Evening games"));

        send(patch("/v1/teams/availability/{id}", availabilityId), owner, "{\"status\":\"CLOSED\"}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CLOSED"));
        list(outsider, "team", teamId.toString()).andExpect(jsonPath("$", hasSize(0)));

        UUID second = api.createdId(post("/v1/teams/{id}/availability", teamId), owner, create("TEAM_LFO"));
        send(patch("/v1/teams/availability/{id}", availabilityId), owner, "{\"status\":\"OPEN\"}")
                .andExpect(status().isConflict());
        send(patch("/v1/teams/availability/{id}", second), owner, "{\"status\":\"CLOSED\"}")
                .andExpect(status().isOk());
        send(patch("/v1/teams/availability/{id}", availabilityId), owner, "{\"status\":\"OPEN\"}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("OPEN"));

        send(patch("/v1/teams/availability/{id}", availabilityId), owner, "{}")
                .andExpect(status().isBadRequest());
        send(patch("/v1/teams/availability/{id}", availabilityId), owner, "{\"status\":\"EXPIRED\"}")
                .andExpect(status().isUnprocessableEntity());
        send(patch("/v1/teams/availability/{id}", availabilityId), owner,
                "{\"expiresAt\":\"" + Instant.now().plus(8, ChronoUnit.DAYS) + "\"}")
                .andExpect(status().isUnprocessableEntity());
        send(patch("/v1/teams/availability/{id}", availabilityId), owner, "{\"visibility\":\"PUBLIC\"}")
                .andExpect(status().isBadRequest());
    }

    @Test
    void expiredAvailabilityDisappearsAndCannotBeChanged() throws Exception {
        UUID availabilityId = api.createdId(post("/v1/teams/{id}/availability", teamId), owner, create("TEAM_LFO"));
        list(outsider, "team", teamId.toString()).andExpect(jsonPath("$", hasSize(1)));

        jdbcTemplate.update("UPDATE team_availability SET expires_at = ? WHERE id = ?",
                Timestamp.from(Instant.now().minusSeconds(60)), availabilityId);

        list(outsider, "team", teamId.toString()).andExpect(jsonPath("$", hasSize(0)));
        assertEquals("EXPIRED", jdbcTemplate.queryForObject(
                "SELECT status FROM team_availability WHERE id = ?", String.class, availabilityId));
        send(patch("/v1/teams/availability/{id}", availabilityId), owner, "{\"message\":\"Still here?\"}")
                .andExpect(status().isConflict());
        mockMvc.perform(get("/v1/search").param("q", teamName).param("type", "TEAM")
                        .header("Authorization", outsider.bearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].mode").doesNotExist());

        // A new announcement can be made once the old one has expired.
        send(post("/v1/teams/{id}/availability", teamId), owner, create("TEAM_LTP"))
                .andExpect(status().isCreated());
    }

    @Test
    void elapsedWindowHidesAvailabilityBeforeItExpires() throws Exception {
        UUID availabilityId = api.createdId(post("/v1/teams/{id}/availability", teamId), owner, create("TEAM_LFO"));
        jdbcTemplate.update("""
                UPDATE team_availability SET available_from = ?, available_until = ? WHERE id = ?
                """, Timestamp.from(Instant.now().minusSeconds(7200)), Timestamp.from(Instant.now().minusSeconds(60)),
                availabilityId);
        list(outsider, "team", teamId.toString()).andExpect(jsonPath("$", hasSize(0)));
    }

    @Test
    void rejectsInvalidAvailability() throws Exception {
        Instant soon = Instant.now().plus(1, ChronoUnit.DAYS);
        send(post("/v1/teams/{id}/availability", teamId), owner,
                "{\"mode\":\"TEAM_LFO\",\"expiresAt\":\"" + Instant.now().plusSeconds(60) + "\"}")
                .andExpect(status().isUnprocessableEntity());
        send(post("/v1/teams/{id}/availability", teamId), owner,
                "{\"mode\":\"TEAM_LFO\",\"expiresAt\":\"" + Instant.now().plus(8, ChronoUnit.DAYS) + "\"}")
                .andExpect(status().isUnprocessableEntity());
        send(post("/v1/teams/{id}/availability", teamId), owner,
                "{\"mode\":\"TEAM_LFO\",\"formatCode\":\"2v2\",\"expiresAt\":\"" + soon + "\"}")
                .andExpect(status().isUnprocessableEntity());
        send(post("/v1/teams/{id}/availability", teamId), owner,
                "{\"mode\":\"TEAM_LFO\",\"availableFrom\":\"" + soon + "\",\"expiresAt\":\"" + soon + "\"}")
                .andExpect(status().isUnprocessableEntity());
        send(post("/v1/teams/{id}/availability", teamId), owner,
                "{\"mode\":\"PLAYER_LFG\",\"expiresAt\":\"" + soon + "\"}")
                .andExpect(status().isBadRequest());
        send(post("/v1/teams/{id}/availability", teamId), owner,
                "{\"mode\":\"TEAM_LFO\",\"message\":\"" + "x".repeat(281) + "\",\"expiresAt\":\"" + soon + "\"}")
                .andExpect(status().isBadRequest());
        send(post("/v1/teams/{id}/availability", teamId), owner, "{\"mode\":\"TEAM_LFO\"}")
                .andExpect(status().isBadRequest());
        assertEquals(0, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM team_availability WHERE team_id = ?", Integer.class, teamId));
    }

    @Test
    void archivedTeamsAndPrivateOwnersAreHidden() throws Exception {
        api.createdId(post("/v1/teams/{id}/availability", teamId), owner, create("TEAM_LFO"));
        jdbcTemplate.update("UPDATE player_profiles SET visibility = 'PRIVATE' WHERE user_id = ?", owner.id());
        list(outsider, "team", teamId.toString()).andExpect(jsonPath("$", hasSize(0)));
        list(member, "team", teamId.toString()).andExpect(jsonPath("$", hasSize(1)));

        mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete("/v1/teams/{id}", teamId)
                        .header("Authorization", owner.bearer()))
                .andExpect(status().isNoContent());
        list(owner, "team", teamId.toString()).andExpect(jsonPath("$", hasSize(0)));
    }

    private String create(String mode) {
        return "{\"mode\":\"%s\",\"expiresAt\":\"%s\"}".formatted(mode, Instant.now().plus(1, ChronoUnit.DAYS));
    }

    private ResultActions send(MockHttpServletRequestBuilder request, TestApi.User user, String body) throws Exception {
        return mockMvc.perform(request
                .header("Authorization", user.bearer())
                .contentType(MediaType.APPLICATION_JSON)
                .content(body));
    }

    private ResultActions list(TestApi.User viewer, String... params) throws Exception {
        MockHttpServletRequestBuilder request = get("/v1/teams/availability").header("Authorization", viewer.bearer());
        for (int i = 0; i < params.length; i += 2) {
            request.param(params[i], params[i + 1]);
        }
        return mockMvc.perform(request).andExpect(status().isOk());
    }
}
