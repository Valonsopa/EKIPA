package app.ekipa.api.postgres;

import static org.hamcrest.Matchers.hasItem;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import app.ekipa.api.support.TestApi;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;

/**
 * GET /v1/teams/invitations expires due invitations (an UPDATE) before listing. It used to run in a read-only
 * transaction, which PostgreSQL refuses ("cannot execute UPDATE in a read-only transaction") while H2 ignores the
 * flag, so the Teams screen failed only on the real database. This runs it on PostgreSQL.
 */
@PostgresTest
class OfficialTeamInvitationPostgresTest {
    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private JdbcTemplate jdbcTemplate;
    private TestApi api;

    @BeforeEach
    void setUp() {
        api = new TestApi(mockMvc, objectMapper, jdbcTemplate);
    }

    @Test
    void listingInvitationsExpiresDueOnesOnPostgres() throws Exception {
        TestApi.User owner = api.verifiedUser("pg_inv_owner");
        TestApi.User invitee = api.verifiedUser("pg_inv_invitee");
        api.selectActivities(owner, "football");
        api.selectActivities(invitee, "football");
        api.grantCreatorLicense(owner, "football");
        api.makeFriends(owner, invitee);
        UUID teamId = api.createTeam(owner, "football", "PG Team " + UUID.randomUUID().toString().substring(0, 8));

        mockMvc.perform(get("/v1/teams/invitations").header("Authorization", invitee.bearer()))
                .andExpect(status().isOk());

        UUID invitationId = api.createdId(post("/v1/teams/{id}/invitations", teamId), owner,
                "{\"userId\":\"" + invitee.id() + "\"}");
        jdbcTemplate.update("UPDATE official_team_invitations SET expires_at = CURRENT_TIMESTAMP - INTERVAL '1 hour' "
                + "WHERE id = ?", invitationId);

        mockMvc.perform(get("/v1/teams/invitations").header("Authorization", invitee.bearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.id == '" + invitationId + "')].status").value(hasItem("EXPIRED")));
        mockMvc.perform(get("/v1/teams/invitations").header("Authorization", owner.bearer()))
                .andExpect(status().isOk());
        mockMvc.perform(get("/v1/teams/creator-eligibility").header("Authorization", owner.bearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.eligible").value(true));
    }
}
