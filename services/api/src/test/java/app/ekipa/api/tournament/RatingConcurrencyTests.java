package app.ekipa.api.tournament;

import static app.ekipa.api.tournament.CompetitionKit.id;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import app.ekipa.api.support.TestApi;
import app.ekipa.api.tournament.CompetitionKit.Outcome;
import app.ekipa.api.tournament.CompetitionKit.Team;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Callable;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;

/**
 * AC-14 and AC-15 under load: results submitted, confirmed, retried and disputed in parallel. Every test releases
 * all requests at the same moment and then checks the database: one result row per fixture, one rating change per
 * team and player, the exact Elo values, and an audit trail that explains every stored rating. Subclasses choose
 * the database; {@code RatingConcurrencyPostgresTest} is the proof on real PostgreSQL.
 */
public abstract class RatingConcurrencyTests {
    private static final int PARALLEL = 8;

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private JdbcTemplate jdbcTemplate;

    private CompetitionKit kit;

    @BeforeEach
    void setUpKit() {
        kit = new CompetitionKit(mockMvc, objectMapper, jdbcTemplate);
    }

    @Test
    void parallelSubmissionsStoreOneResultAndParallelConfirmationsChangeRatingsOnce() throws Exception {
        String activity = "football";
        TestApi.User organiser = kit.user("rc_org");
        TestApi.User referee = kit.user("rc_ref");
        Team home = kit.team(activity, "rc_home", 1);
        Team away = kit.team(activity, "rc_away", 1);
        UUID tournament = kit.tournament(organiser, activity, "KNOCKOUT", null, null);
        kit.registerAll(tournament, List.of(home, away));
        kit.start(tournament, organiser).andExpect(status().isOk());
        UUID fixture = id(kit.knockout(kit.view(tournament, organiser), 1, 1));
        kit.assignReferee(tournament, fixture, organiser, referee).andExpect(status().isOk());

        // Both teams, the referee and the organiser submit the same score at the same moment.
        List<TestApi.User> submitters = List.of(home.owner(), away.owner(), referee, organiser);
        List<Callable<Outcome>> submissions = new ArrayList<>();
        for (int i = 0; i < PARALLEL; i++) {
            TestApi.User submitter = submitters.get(i % submitters.size());
            submissions.add(() -> kit.outcome(kit.submit(tournament, fixture, submitter, 3, 1)));
        }
        assertThat(CompetitionKit.runTogether(submissions)).extracting(Outcome::status).containsOnly(200);
        assertThat(kit.count("SELECT COUNT(*) FROM fixture_results WHERE fixture_id = ?", fixture)).isEqualTo(1);
        assertThat(kit.changesFor(fixture)).isZero();

        // The referee and the organiser confirm at the same moment, several times each.
        List<Callable<Outcome>> confirmations = new ArrayList<>();
        for (int i = 0; i < PARALLEL; i++) {
            TestApi.User confirmer = i % 2 == 0 ? referee : organiser;
            confirmations.add(() -> kit.outcome(kit.confirm(tournament, fixture, confirmer)));
        }
        assertThat(CompetitionKit.runTogether(confirmations)).extracting(Outcome::status).containsOnly(200);
        assertRatedOnce(activity, fixture, home, away);

        // A retry after success changes nothing.
        kit.confirm(tournament, fixture, referee).andExpect(status().isOk());
        assertRatedOnce(activity, fixture, home, away);
        kit.assertHistoryExplainsRatings(kit.activeSeason(activity));
    }

    @Test
    void parallelConfirmationsOfDifferentGamesNeverLoseARatingChange() throws Exception {
        String activity = "basketball";
        TestApi.User organiser = kit.user("rc_org");
        List<Team> teams = new ArrayList<>();
        for (int i = 0; i < 4; i++) {
            teams.add(kit.team(activity, "rc_g" + i, 0));
        }
        // One group of four: six games, every team plays three of them.
        UUID tournament = kit.tournament(organiser, activity, "GROUPS_KNOCKOUT", 1, 2);
        kit.registerAll(tournament, teams);
        JsonNode started = kit.json(kit.start(tournament, organiser).andExpect(status().isOk()));
        List<JsonNode> games = kit.fixtures(started, f -> "GROUP".equals(f.get("stage").asText()));
        assertThat(games).hasSize(6);
        for (JsonNode game : games) {
            kit.submit(tournament, id(game), organiser, 2, 1).andExpect(status().isOk());
        }

        // All six games, each confirmed twice, at the same moment.
        List<Callable<Outcome>> confirmations = new ArrayList<>();
        for (JsonNode game : games) {
            for (int i = 0; i < 2; i++) {
                confirmations.add(() -> kit.outcome(kit.confirm(tournament, id(game), organiser)));
            }
        }
        assertThat(CompetitionKit.runTogether(confirmations)).extracting(Outcome::status).containsOnly(200);

        UUID season = kit.activeSeason(activity);
        int total = 0;
        for (Team team : teams) {
            assertThat(kit.count("""
                    SELECT COUNT(*) FROM rating_changes WHERE season_id = ? AND subject_type = 'TEAM' AND subject_id = ?
                    """, season, team.id())).isEqualTo(3);
            assertThat(kit.count("""
                    SELECT COUNT(*) FROM competitor_ratings
                    WHERE season_id = ? AND subject_type = 'TEAM' AND subject_id = ? AND games_played = 3
                    """, season, team.id())).isEqualTo(1);
            total += kit.rating(activity, "TEAM", team.id());
        }
        // Team games are zero-sum: four new teams still hold 4 x 1000 between them.
        assertThat(total).isEqualTo(4000);
        kit.assertHistoryExplainsRatings(season);
        // The last group game built the knockout exactly once: the top two meet in the final.
        JsonNode after = kit.view(tournament, organiser);
        assertThat(after.get("status").asText()).isEqualTo("KNOCKOUT");
        assertThat(kit.fixtures(after, f -> "KNOCKOUT".equals(f.get("stage").asText()))).hasSize(1);
        assertThat(kit.knockout(after, 1, 1).get("status").asText()).isEqualTo("READY");
    }

    @Test
    void aDisputeRacingAConfirmationEitherFreezesTheResultOrComesTooLate() throws Exception {
        String activity = "volleyball";
        TestApi.User organiser = kit.user("rc_org");
        TestApi.User referee = kit.user("rc_ref");
        List<Team> teams = new ArrayList<>();
        for (int i = 0; i < 8; i++) {
            teams.add(kit.team(activity, "rc_d" + i, 0));
        }
        UUID tournament = kit.tournament(organiser, activity, "KNOCKOUT", null, null);
        kit.registerAll(tournament, teams);
        JsonNode started = kit.json(kit.start(tournament, organiser).andExpect(status().isOk()));
        for (int slot = 1; slot <= 4; slot++) {
            JsonNode game = kit.knockout(started, 1, slot);
            UUID fixture = id(game);
            Team homeTeam = byId(teams, game.get("homeTeamId").asText());
            Team awayTeam = byId(teams, game.get("awayTeamId").asText());
            kit.assignReferee(tournament, fixture, organiser, referee).andExpect(status().isOk());
            kit.submit(tournament, fixture, homeTeam.owner(), 2, 0).andExpect(status().isOk());

            List<Outcome> outcomes = CompetitionKit.runTogether(List.<Callable<Outcome>>of(
                    () -> kit.outcome(kit.dispute(tournament, fixture, awayTeam.owner())),
                    () -> kit.outcome(kit.confirm(tournament, fixture, referee)),
                    () -> kit.outcome(kit.confirm(tournament, fixture, referee))));
            Outcome dispute = outcomes.get(0);
            String status = jdbcTemplate.queryForObject(
                    "SELECT status FROM fixture_results WHERE fixture_id = ?", String.class, fixture);
            if (dispute.status() == 201) {
                // The dispute came first: both confirmations were refused and no rating moved.
                assertThat(outcomes.subList(1, 3)).containsOnly(new Outcome(409, "RESULT_DISPUTED"));
                assertThat(status).isEqualTo("DISPUTED");
                assertThat(kit.changesFor(fixture)).isZero();
                assertThat(kit.rating(activity, "TEAM", homeTeam.id())).isEqualTo(1000);
            } else {
                // A confirmation came first: the result is final and the late dispute is refused.
                assertThat(dispute).isEqualTo(new Outcome(409, "RESULT_ALREADY_VERIFIED"));
                assertThat(outcomes.subList(1, 3)).extracting(Outcome::status).containsOnly(200);
                assertThat(status).isEqualTo("VERIFIED");
                assertThat(kit.changesFor(fixture)).isEqualTo(4);
                assertThat(kit.rating(activity, "TEAM", homeTeam.id())).isEqualTo(1016);
            }
        }
        kit.assertHistoryExplainsRatings(kit.activeSeason(activity));
    }

    /** Two team changes plus one per player, with the K = 32 values for equal ratings, and one game each. */
    private void assertRatedOnce(String activity, UUID fixture, Team home, Team away) {
        assertThat(kit.changesFor(fixture)).isEqualTo(2 + home.memberIds().size() + away.memberIds().size());
        assertThat(kit.rating(activity, "TEAM", home.id())).isEqualTo(1016);
        assertThat(kit.rating(activity, "TEAM", away.id())).isEqualTo(984);
        for (UUID player : home.memberIds()) {
            assertThat(kit.rating(activity, "PLAYER", player)).isEqualTo(1016);
        }
        for (UUID player : away.memberIds()) {
            assertThat(kit.rating(activity, "PLAYER", player)).isEqualTo(984);
        }
        assertThat(kit.count("""
                SELECT COUNT(*) FROM competitor_ratings r JOIN seasons s ON s.id = r.season_id
                WHERE s.active_activity_slug = ? AND r.subject_type = 'TEAM' AND r.subject_id IN (?, ?)
                  AND r.games_played = 1
                """, activity, home.id(), away.id())).isEqualTo(2);
        assertThat(jdbcTemplate.queryForObject("SELECT status FROM fixture_results WHERE fixture_id = ?",
                String.class, fixture)).isEqualTo("VERIFIED");
    }

    private static Team byId(List<Team> teams, String id) {
        return teams.stream().filter(team -> team.id().toString().equals(id)).findFirst().orElseThrow();
    }
}
