package app.ekipa.api.xp;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import app.ekipa.api.support.TestApi;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.sql.Timestamp;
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

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class XpControllerTest {
    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private XpService xpService;

    private UUID liveMatch(TestApi api, TestApi.User owner, TestApi.User... players) throws Exception {
        UUID match = api.createMatch(owner, "football", Instant.now().plusSeconds(3600));
        for (TestApi.User p : players) {
            mockMvc.perform(post("/v1/matches/{id}/join", match).header("Authorization", p.bearer())).andExpect(status().isOk());
        }
        jdbc.update("UPDATE matches SET start_at = ?, end_at = ? WHERE id = ?",
                Timestamp.from(Instant.now().minusSeconds(60)), Timestamp.from(Instant.now().plusSeconds(1800)), match);
        return match;
    }

    private void checkIn(TestApi.User owner, UUID match, TestApi.User player) throws Exception {
        mockMvc.perform(post("/v1/matches/{id}/participants/{p}/check-in", match, player.id()).header("Authorization", owner.bearer()))
                .andExpect(status().isNoContent());
    }

    @Test
    void verifiedAttendanceAwardsOnceAndOrganiserGetsOrganiseXp() throws Exception {
        TestApi api = new TestApi(mockMvc, objectMapper, jdbc);
        TestApi.User owner = api.verifiedUser("xo");
        TestApi.User player = api.verifiedUser("xp");
        api.selectActivities(owner, "football");
        api.selectActivities(player, "football");
        UUID match = liveMatch(api, owner, player);

        // Joining alone earns nothing: only verified attendance counts.
        mockMvc.perform(get("/v1/me/xp").header("Authorization", player.bearer())).andExpect(jsonPath("$.total").value(0));
        checkIn(owner, match, player);
        checkIn(owner, match, player); // repeat check-in never pays twice
        mockMvc.perform(get("/v1/me/xp").header("Authorization", player.bearer())).andExpect(jsonPath("$.total").value(20));
        mockMvc.perform(get("/v1/me/xp").header("Authorization", owner.bearer())).andExpect(jsonPath("$.total").value(10));

        // The same key written again (a retry, a second server) leaves one row.
        assertThat(xpService.award(player.id(), "ATTEND:" + match, "VERIFIED_MATCH", 20, match, "football", Instant.now())).isFalse();
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM player_xp_events WHERE user_id = ?", Integer.class, player.id())).isEqualTo(1);
    }

    @Test
    void leaderboardScopesPrivacyAndReversal() throws Exception {
        TestApi api = new TestApi(mockMvc, objectMapper, jdbc);
        TestApi.User owner = api.verifiedUser("lo");
        TestApi.User a = api.verifiedUser("la");
        TestApi.User hidden = api.verifiedUser("lh");
        TestApi.User outsider = api.verifiedUser("lx");
        for (TestApi.User u : new TestApi.User[] {owner, a, hidden}) {
            api.selectActivities(u, "football");
        }
        UUID match = liveMatch(api, owner, a, hidden);
        checkIn(owner, match, a);
        checkIn(owner, match, hidden);
        mockMvc.perform(patch("/v1/me/profile").header("Authorization", hidden.bearer())
                .contentType(MediaType.APPLICATION_JSON).content("{\"visibility\":\"PRIVATE\"}")).andExpect(status().isOk());

        // A stranger sees public players only, not the private one, and has no position of their own.
        mockMvc.perform(get("/v1/xp/leaderboard").header("Authorization", outsider.bearer()).param("activity", "football"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.entries[?(@.userId=='" + hidden.id() + "')]", hasSize(0)))
                .andExpect(jsonPath("$.entries[?(@.userId=='" + a.id() + "')]", hasSize(1)))
                .andExpect(jsonPath("$.me").doesNotExist());
        // The private player still sees themself.
        mockMvc.perform(get("/v1/xp/leaderboard").header("Authorization", hidden.bearer()))
                .andExpect(jsonPath("$.me.xp").value(20));
        // Friends scope only lists friends and self.
        api.makeFriends(outsider, a);
        mockMvc.perform(get("/v1/xp/leaderboard").header("Authorization", outsider.bearer()).param("scope", "friends"))
                .andExpect(jsonPath("$.entries", hasSize(1)))
                .andExpect(jsonPath("$.entries[0].userId").value(a.id().toString()));
        mockMvc.perform(get("/v1/xp/leaderboard").header("Authorization", outsider.bearer()).param("scope", "nope"))
                .andExpect(status().isBadRequest());

        // Admin reversal removes the points from boards and totals but keeps the audit row.
        TestApi.User admin = api.verifiedUser("ladm");
        api.grantRole(admin, "SUPER_ADMIN");
        UUID eventId = jdbc.queryForObject("SELECT id FROM player_xp_events WHERE user_id = ?", UUID.class, a.id());
        mockMvc.perform(post("/v1/admin/xp/{id}/reverse", eventId).header("Authorization", a.bearer())
                .contentType(MediaType.APPLICATION_JSON).content("{\"reason\":\"fraud\"}")).andExpect(status().isForbidden());
        mockMvc.perform(post("/v1/admin/xp/{id}/reverse", eventId).header("Authorization", admin.bearer())
                .contentType(MediaType.APPLICATION_JSON).content("{\"reason\":\"fraud\"}")).andExpect(status().isOk());
        mockMvc.perform(post("/v1/admin/xp/{id}/reverse", eventId).header("Authorization", admin.bearer())
                .contentType(MediaType.APPLICATION_JSON).content("{\"reason\":\"fraud\"}")).andExpect(status().isNotFound());
        mockMvc.perform(get("/v1/me/xp").header("Authorization", a.bearer())).andExpect(jsonPath("$.total").value(0));
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM player_xp_events WHERE id = ?", Integer.class, eventId)).isEqualTo(1);
    }
}
