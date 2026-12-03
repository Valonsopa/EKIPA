package app.ekipa.api.tournament;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import app.ekipa.api.support.TestApi;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.function.Predicate;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/** Shared steps for the competition tests: teams, tournaments, results, disputes and rating checks. */
public final class CompetitionKit {
    private final MockMvc mockMvc;
    private final ObjectMapper objectMapper;
    private final JdbcTemplate jdbcTemplate;
    private final TestApi api;

    public CompetitionKit(MockMvc mockMvc, ObjectMapper objectMapper, JdbcTemplate jdbcTemplate) {
        this.mockMvc = mockMvc;
        this.objectMapper = objectMapper;
        this.jdbcTemplate = jdbcTemplate;
        this.api = new TestApi(mockMvc, objectMapper, jdbcTemplate);
    }

    /** An official team: its owner and the other members (plain players). */
    public record Team(UUID id, String name, TestApi.User owner, List<TestApi.User> players) {
        public List<UUID> memberIds() {
            List<UUID> ids = new ArrayList<>();
            ids.add(owner.id());
            players.forEach(player -> ids.add(player.id()));
            return ids;
        }
    }

    public TestApi api() {
        return api;
    }

    public TestApi.User user(String prefix) throws Exception {
        return api.verifiedUser(prefix);
    }

    public TestApi.User superAdmin() throws Exception {
        TestApi.User admin = api.verifiedUser("cp_admin");
        jdbcTemplate.update("INSERT INTO user_roles (user_id, role_code, granted_at) VALUES (?, 'SUPER_ADMIN', ?)",
                admin.id(), Timestamp.from(Instant.now()));
        return admin;
    }

    /** A new team in {@code activity} with an owner and {@code players} more members. */
    public Team team(String activity, String prefix, int players) throws Exception {
        TestApi.User owner = api.verifiedUser(prefix);
        api.selectActivities(owner, activity);
        api.grantCreatorLicense(owner, activity);
        String name = prefix + " " + UUID.randomUUID().toString().substring(0, 6);
        UUID teamId = api.createTeam(owner, activity, name);
        List<TestApi.User> members = new ArrayList<>();
        for (int i = 0; i < players; i++) {
            TestApi.User player = api.verifiedUser(prefix + "_p");
            api.selectActivities(player, activity);
            api.addTeamMember(teamId, owner, player);
            members.add(player);
        }
        return new Team(teamId, name, owner, List.copyOf(members));
    }

    public UUID tournament(TestApi.User organiser, String activity, String format, Integer groups, Integer advance)
            throws Exception {
        String groupFields = groups == null ? "" : ",\"groupCount\":%d,\"advancePerGroup\":%d".formatted(groups, advance);
        JsonNode created = json(send(post("/v1/tournaments"), organiser, """
                {"activitySlug":"%s","name":"Cup %s","format":"%s"%s}
                """.formatted(activity, UUID.randomUUID().toString().substring(0, 6), format, groupFields))
                .andExpect(status().isCreated()));
        return UUID.fromString(created.get("id").asText());
    }

    public ResultActions register(UUID tournamentId, TestApi.User manager, UUID teamId) throws Exception {
        return send(post("/v1/tournaments/{id}/teams", tournamentId), manager, "{\"teamId\":\"" + teamId + "\"}");
    }

    public void registerAll(UUID tournamentId, List<Team> teams) throws Exception {
        for (Team team : teams) {
            register(tournamentId, team.owner(), team.id()).andExpect(status().isOk());
        }
    }

    public ResultActions start(UUID tournamentId, TestApi.User user) throws Exception {
        return send(post("/v1/tournaments/{id}/start", tournamentId), user);
    }

    public JsonNode view(UUID tournamentId, TestApi.User viewer) throws Exception {
        return json(send(get("/v1/tournaments/{id}", tournamentId), viewer).andExpect(status().isOk()));
    }

    public ResultActions assignReferee(UUID tournamentId, UUID fixtureId, TestApi.User user, TestApi.User referee)
            throws Exception {
        return send(put("/v1/tournaments/{id}/fixtures/{fixtureId}/referee", tournamentId, fixtureId), user,
                "{\"userId\":\"" + referee.id() + "\"}");
    }

    public ResultActions submit(UUID tournamentId, UUID fixtureId, TestApi.User user, int home, int away)
            throws Exception {
        return send(post("/v1/tournaments/{id}/fixtures/{fixtureId}/result", tournamentId, fixtureId), user,
                "{\"homeScore\":%d,\"awayScore\":%d}".formatted(home, away));
    }

    public ResultActions confirm(UUID tournamentId, UUID fixtureId, TestApi.User user) throws Exception {
        return send(post("/v1/tournaments/{id}/fixtures/{fixtureId}/result/confirm", tournamentId, fixtureId), user);
    }

    public ResultActions dispute(UUID tournamentId, UUID fixtureId, TestApi.User user) throws Exception {
        return send(post("/v1/tournaments/{id}/fixtures/{fixtureId}/result/dispute", tournamentId, fixtureId), user,
                "{\"reason\":\"The score was 1-3, not 3-1\"}");
    }

    public ResultActions review(UUID tournamentId, UUID fixtureId, TestApi.User user) throws Exception {
        return send(post("/v1/tournaments/{id}/fixtures/{fixtureId}/result/dispute/review", tournamentId, fixtureId),
                user);
    }

    public ResultActions resolve(UUID tournamentId, UUID fixtureId, TestApi.User user, int home, int away)
            throws Exception {
        return send(post("/v1/tournaments/{id}/fixtures/{fixtureId}/result/dispute/resolve", tournamentId, fixtureId),
                user, "{\"homeScore\":%d,\"awayScore\":%d,\"note\":\"Checked the video\"}".formatted(home, away));
    }

    public ResultActions reject(UUID tournamentId, UUID fixtureId, TestApi.User user) throws Exception {
        return send(post("/v1/tournaments/{id}/fixtures/{fixtureId}/result/dispute/reject", tournamentId, fixtureId),
                user, "{\"note\":\"The submitted score stands\"}");
    }

    /** Submits and confirms a score as the organiser. */
    public void play(UUID tournamentId, UUID fixtureId, TestApi.User organiser, int home, int away) throws Exception {
        submit(tournamentId, fixtureId, organiser, home, away).andExpect(status().isOk());
        confirm(tournamentId, fixtureId, organiser).andExpect(status().isOk());
    }

    public List<JsonNode> fixtures(JsonNode tournament, Predicate<JsonNode> filter) {
        List<JsonNode> found = new ArrayList<>();
        tournament.get("fixtures").forEach(fixture -> {
            if (filter.test(fixture)) {
                found.add(fixture);
            }
        });
        return found;
    }

    public JsonNode knockout(JsonNode tournament, int round, int slot) {
        List<JsonNode> found = fixtures(tournament, fixture -> "KNOCKOUT".equals(fixture.get("stage").asText())
                && fixture.get("round").asInt() == round && fixture.get("slot").asInt() == slot);
        assertThat(found).as("knockout round %d slot %d", round, slot).hasSize(1);
        return found.get(0);
    }

    public JsonNode between(JsonNode tournament, UUID first, UUID second) {
        List<JsonNode> found = fixtures(tournament, fixture -> {
            String home = fixture.get("homeTeamId").asText();
            String away = fixture.get("awayTeamId").asText();
            return (home.equals(first.toString()) && away.equals(second.toString()))
                    || (home.equals(second.toString()) && away.equals(first.toString()));
        });
        assertThat(found).hasSize(1);
        return found.get(0);
    }

    public static UUID id(JsonNode node) {
        return UUID.fromString(node.get("id").asText());
    }

    /** Current rating in the activity's active season; the base rating (1000) when there is no row yet. */
    public int rating(String activity, String type, UUID subjectId) {
        List<Integer> found = jdbcTemplate.queryForList("""
                SELECT r.rating FROM competitor_ratings r JOIN seasons s ON s.id = r.season_id
                WHERE s.active_activity_slug = ? AND r.subject_type = ? AND r.subject_id = ?
                """, Integer.class, activity, type, subjectId);
        return found.isEmpty() ? 1000 : found.get(0);
    }

    public int ratingIn(UUID seasonId, String type, UUID subjectId) {
        return jdbcTemplate.queryForObject("""
                SELECT rating FROM competitor_ratings WHERE season_id = ? AND subject_type = ? AND subject_id = ?
                """, Integer.class, seasonId, type, subjectId);
    }

    public UUID activeSeason(String activity) {
        return jdbcTemplate.queryForObject("SELECT id FROM seasons WHERE active_activity_slug = ?", UUID.class,
                activity);
    }

    public int changesFor(UUID fixtureId) {
        return count("""
                SELECT COUNT(*) FROM rating_changes c JOIN fixture_results r ON r.id = c.result_id
                WHERE r.fixture_id = ?
                """, fixtureId);
    }

    /** The audit trail explains every stored rating: start of the season plus every recorded change. */
    public void assertHistoryExplainsRatings(UUID seasonId) {
        List<String> mismatches = jdbcTemplate.query("""
                SELECT r.subject_type, r.subject_id, r.rating, s.base_rating,
                       (SELECT COALESCE(SUM(c.rating_after - c.rating_before), 0) FROM rating_changes c
                        WHERE c.season_id = r.season_id AND c.subject_type = r.subject_type
                          AND c.subject_id = r.subject_id) AS changed,
                       (SELECT MAX(c.rating_before) FROM rating_changes c
                        WHERE c.season_id = r.season_id AND c.subject_type = r.subject_type
                          AND c.subject_id = r.subject_id AND c.reason = 'SEASON_START') AS carried_from
                FROM competitor_ratings r JOIN seasons s ON s.id = r.season_id
                WHERE r.season_id = ?
                """, (rs, row) -> {
            // A carried-over rating starts from last season's value; its SEASON_START change moves it to the new start.
            Integer carriedFrom = rs.getObject("carried_from", Integer.class);
            int start = carriedFrom != null ? carriedFrom : rs.getInt("base_rating");
            int expected = start + rs.getInt("changed");
            return expected == rs.getInt("rating") ? null
                    : rs.getString("subject_type") + " " + rs.getObject("subject_id") + ": " + rs.getInt("rating")
                            + " but history says " + expected;
        }, seasonId);
        assertThat(mismatches.stream().filter(java.util.Objects::nonNull).toList()).isEmpty();
    }

    public int count(String sql, Object... arguments) {
        Integer count = jdbcTemplate.queryForObject(sql, Integer.class, arguments);
        return count == null ? 0 : count;
    }

    public ResultActions send(MockHttpServletRequestBuilder request, TestApi.User user) throws Exception {
        return mockMvc.perform(request.header("Authorization", user.bearer()));
    }

    public ResultActions send(MockHttpServletRequestBuilder request, TestApi.User user, String body) throws Exception {
        return mockMvc.perform(request
                .header("Authorization", user.bearer())
                .contentType(MediaType.APPLICATION_JSON)
                .content(body));
    }

    public JsonNode json(ResultActions result) throws Exception {
        return objectMapper.readTree(result.andReturn().getResponse().getContentAsString());
    }

    /** The HTTP status and the error code (or null) of a finished request. */
    public record Outcome(int status, String code) {}

    public Outcome outcome(ResultActions result) throws Exception {
        String body = result.andReturn().getResponse().getContentAsString();
        JsonNode node = body.isEmpty() ? null : objectMapper.readTree(body);
        String code = node != null && node.has("code") ? node.get("code").asText() : null;
        return new Outcome(result.andReturn().getResponse().getStatus(), code);
    }

    /** Starts every call at the same moment and returns the results in the same order. */
    public static <T> List<T> runTogether(List<Callable<T>> calls) throws Exception {
        CountDownLatch ready = new CountDownLatch(calls.size());
        CountDownLatch start = new CountDownLatch(1);
        ExecutorService executor = Executors.newFixedThreadPool(calls.size());
        try {
            List<Future<T>> futures = new ArrayList<>();
            for (Callable<T> call : calls) {
                futures.add(executor.submit(() -> {
                    ready.countDown();
                    if (!start.await(30, TimeUnit.SECONDS)) {
                        throw new IllegalStateException("Parallel requests did not start");
                    }
                    return call.call();
                }));
            }
            assertThat(ready.await(30, TimeUnit.SECONDS)).isTrue();
            start.countDown();
            List<T> results = new ArrayList<>();
            for (Future<T> future : futures) {
                results.add(future.get(90, TimeUnit.SECONDS));
            }
            return results;
        } finally {
            executor.shutdownNow();
        }
    }
}
