package app.ekipa.api.tournament;

import static app.ekipa.api.tournament.CompetitionKit.id;
import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import app.ekipa.api.support.TestApi;
import app.ekipa.api.tournament.CompetitionKit.Team;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;

/**
 * Competition end to end (T04): ranked results that change ratings once (AC-14), disputes that freeze ratings
 * (AC-15), seasons and group-plus-knockout tournaments (AC-16) and referee permissions (AC-17). Subclasses choose
 * the database (H2 or real PostgreSQL). Each test uses its own activity where seasons or ratings could interfere.
 */
public abstract class CompetitionFlowTests {
    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private JdbcTemplate jdbcTemplate;

    private CompetitionKit kit;

    @BeforeEach
    void setUpKit() {
        kit = new CompetitionKit(mockMvc, objectMapper, jdbcTemplate);
    }

    @Test
    void aVerifiedResultChangesTeamAndPlayerRatingsExactlyOnce() throws Exception {
        String activity = "football";
        TestApi.User organiser = kit.user("cp_org");
        TestApi.User referee = kit.user("cp_ref");
        Team home = kit.team(activity, "cp_home", 1);
        Team away = kit.team(activity, "cp_away", 1);
        UUID tournament = kit.tournament(organiser, activity, "KNOCKOUT", null, null);
        kit.registerAll(tournament, List.of(home, away));
        kit.start(tournament, organiser).andExpect(status().isOk()).andExpect(jsonPath("$.status").value("KNOCKOUT"));
        UUID finalId = id(kit.knockout(kit.view(tournament, organiser), 1, 1));
        kit.assignReferee(tournament, finalId, organiser, referee).andExpect(status().isOk());

        // Submitted, not yet verified: no rating moves.
        kit.submit(tournament, finalId, home.owner(), 2, 1)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.status").value("SUBMITTED"))
                .andExpect(jsonPath("$.status").value("READY"));
        // Submitting the same score again is harmless; a different score is refused.
        kit.submit(tournament, finalId, referee, 2, 1).andExpect(status().isOk());
        kit.submit(tournament, finalId, away.owner(), 1, 2)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("RESULT_ALREADY_SUBMITTED"));
        assertThat(kit.count("SELECT COUNT(*) FROM fixture_results WHERE fixture_id = ?", finalId)).isEqualTo(1);
        assertThat(kit.changesFor(finalId)).isZero();
        assertThat(kit.rating(activity, "TEAM", home.id())).isEqualTo(1000);

        // A team cannot verify its own result; the referee can.
        kit.confirm(tournament, finalId, home.owner())
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("RESULT_CONFIRM_FORBIDDEN"));
        kit.confirm(tournament, finalId, referee)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.status").value("VERIFIED"))
                .andExpect(jsonPath("$.status").value("COMPLETED"))
                .andExpect(jsonPath("$.winnerTeamId").value(home.id().toString()));

        // Confirming again, by the referee or the organiser, changes nothing.
        kit.confirm(tournament, finalId, referee).andExpect(status().isOk());
        kit.confirm(tournament, finalId, organiser)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.status").value("VERIFIED"));
        kit.submit(tournament, finalId, home.owner(), 2, 1)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("RESULT_ALREADY_VERIFIED"));
        kit.dispute(tournament, finalId, away.owner())
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("RESULT_ALREADY_VERIFIED"));

        // Exactly one change per team and per player, with the Elo values for equal ratings (K = 32).
        assertThat(kit.changesFor(finalId)).isEqualTo(2 + 4);
        assertThat(kit.rating(activity, "TEAM", home.id())).isEqualTo(1016);
        assertThat(kit.rating(activity, "TEAM", away.id())).isEqualTo(984);
        for (UUID player : home.memberIds()) {
            assertThat(kit.rating(activity, "PLAYER", player)).isEqualTo(1016);
        }
        for (UUID player : away.memberIds()) {
            assertThat(kit.rating(activity, "PLAYER", player)).isEqualTo(984);
        }
        UUID season = kit.activeSeason(activity);
        assertThat(kit.count("""
                SELECT COUNT(*) FROM competitor_ratings
                WHERE season_id = ? AND subject_id = ? AND games_played = 1 AND wins = 1
                """, season, home.id())).isEqualTo(1);
        assertThat(jdbcTemplate.queryForObject(
                "SELECT season_id FROM fixture_results WHERE fixture_id = ?", UUID.class, finalId)).isEqualTo(season);
        kit.assertHistoryExplainsRatings(season);

        // The final crowned the champion, and the leaderboard shows the new ratings.
        JsonNode done = kit.view(tournament, home.players().get(0));
        assertThat(done.get("status").asText()).isEqualTo("COMPLETED");
        assertThat(done.get("championTeamId").asText()).isEqualTo(home.id().toString());
        kit.send(get("/v1/ratings/leaderboard").param("activitySlug", activity).param("subjectType", "TEAM"),
                        organiser)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.seasonId").value(season.toString()))
                .andExpect(jsonPath("$.entries[?(@.subjectId == '%s' && @.rating == 1016 && @.wins == 1)]"
                        .formatted(home.id()), hasSize(1)));
    }

    @Test
    void aDisputeFreezesRatingsUntilItIsResolved() throws Exception {
        String activity = "basketball";
        TestApi.User organiser = kit.user("cp_org");
        TestApi.User referee = kit.user("cp_ref");
        TestApi.User outsider = kit.user("cp_out");
        TestApi.User admin = kit.superAdmin();
        List<Team> teams = new ArrayList<>();
        for (int i = 0; i < 4; i++) {
            teams.add(kit.team(activity, "cp_bb" + i, 0));
        }
        UUID tournament = kit.tournament(organiser, activity, "KNOCKOUT", null, null);
        kit.registerAll(tournament, teams);
        kit.start(tournament, organiser).andExpect(status().isOk());
        JsonNode drawn = kit.view(tournament, organiser);
        JsonNode semiOne = kit.knockout(drawn, 1, 1);
        JsonNode semiTwo = kit.knockout(drawn, 1, 2);
        UUID first = id(semiOne);
        Team firstHome = byId(teams, semiOne.get("homeTeamId").asText());
        Team firstAway = byId(teams, semiOne.get("awayTeamId").asText());
        kit.assignReferee(tournament, first, organiser, referee).andExpect(status().isOk());

        kit.submit(tournament, first, firstHome.owner(), 3, 1).andExpect(status().isOk());
        // Only the two teams can dispute.
        kit.dispute(tournament, first, outsider)
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("DISPUTE_TEAMS_ONLY"));
        kit.dispute(tournament, first, referee)
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("DISPUTE_TEAMS_ONLY"));
        kit.dispute(tournament, first, firstAway.owner())
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.result.status").value("DISPUTED"))
                .andExpect(jsonPath("$.result.dispute.status").value("OPEN"))
                .andExpect(jsonPath("$.result.dispute.openedByUserId").value(firstAway.owner().id().toString()));

        // AC-15: a disputed result cannot be confirmed and changes no rating.
        kit.confirm(tournament, first, referee)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("RESULT_DISPUTED"));
        kit.confirm(tournament, first, organiser)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("RESULT_DISPUTED"));
        kit.submit(tournament, first, firstHome.owner(), 3, 1)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("RESULT_DISPUTED"));
        assertThat(kit.changesFor(first)).isZero();

        // OPEN -> UNDER_REVIEW -> RESOLVED/REJECTED, and only the organiser or a super admin reviews.
        kit.resolve(tournament, first, organiser, 3, 1)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("DISPUTE_INVALID_TRANSITION"));
        kit.review(tournament, first, firstHome.owner())
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("TOURNAMENT_ORGANISER_ONLY"));
        kit.review(tournament, first, referee).andExpect(status().isForbidden());
        kit.review(tournament, first, organiser)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.dispute.status").value("UNDER_REVIEW"))
                .andExpect(jsonPath("$.result.status").value("DISPUTED"));
        kit.review(tournament, first, organiser)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("DISPUTE_INVALID_TRANSITION"));
        kit.confirm(tournament, first, referee)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("RESULT_DISPUTED"));
        assertThat(kit.changesFor(first)).isZero();

        // Rejecting the dispute changes no rating either: the result waits for confirmation again.
        kit.reject(tournament, first, organiser)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.dispute.status").value("REJECTED"))
                .andExpect(jsonPath("$.result.status").value("SUBMITTED"))
                .andExpect(jsonPath("$.status").value("READY"));
        assertThat(kit.changesFor(first)).isZero();
        assertThat(kit.rating(activity, "TEAM", firstHome.id())).isEqualTo(1000);
        kit.dispute(tournament, first, firstAway.owner())
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("DISPUTE_ALREADY_OPENED"));
        kit.confirm(tournament, first, referee)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.status").value("VERIFIED"));
        assertThat(kit.changesFor(first)).isEqualTo(4);
        assertThat(kit.rating(activity, "TEAM", firstHome.id())).isEqualTo(1016);

        // The other semi-final: a super admin reviews and resolves with the corrected score.
        UUID second = id(semiTwo);
        Team secondHome = byId(teams, semiTwo.get("homeTeamId").asText());
        Team secondAway = byId(teams, semiTwo.get("awayTeamId").asText());
        kit.submit(tournament, second, secondHome.owner(), 2, 0).andExpect(status().isOk());
        kit.dispute(tournament, second, secondAway.owner()).andExpect(status().isCreated());
        kit.review(tournament, second, admin).andExpect(status().isOk());
        kit.resolve(tournament, second, admin, 2, 2)
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code").value("KNOCKOUT_DRAW_NOT_ALLOWED"));
        assertThat(kit.changesFor(second)).isZero();
        kit.resolve(tournament, second, admin, 0, 1)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.dispute.status").value("RESOLVED"))
                .andExpect(jsonPath("$.result.dispute.reviewerUserId").value(admin.id().toString()))
                .andExpect(jsonPath("$.result.status").value("VERIFIED"))
                .andExpect(jsonPath("$.result.homeScore").value(0))
                .andExpect(jsonPath("$.result.awayScore").value(1))
                .andExpect(jsonPath("$.winnerTeamId").value(secondAway.id().toString()));
        assertThat(kit.changesFor(second)).isEqualTo(4);
        assertThat(kit.rating(activity, "TEAM", secondAway.id())).isEqualTo(1016);
        assertThat(kit.rating(activity, "TEAM", secondHome.id())).isEqualTo(984);
        kit.resolve(tournament, second, admin, 0, 1)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("DISPUTE_INVALID_TRANSITION"));
        assertThat(kit.changesFor(second)).isEqualTo(4);

        JsonNode finalFixture = kit.knockout(kit.view(tournament, organiser), 2, 1);
        assertThat(finalFixture.get("status").asText()).isEqualTo("READY");
        assertThat(finalFixture.get("homeTeamId").asText()).isEqualTo(firstHome.id().toString());
        assertThat(finalFixture.get("awayTeamId").asText()).isEqualTo(secondAway.id().toString());
        kit.assertHistoryExplainsRatings(kit.activeSeason(activity));
    }

    @Test
    void onlyTheAssignedRefereeOrTheOrganiserConfirmsAResult() throws Exception {
        String activity = "volleyball";
        TestApi.User organiser = kit.user("cp_org");
        TestApi.User refereeOne = kit.user("cp_ref1");
        TestApi.User refereeTwo = kit.user("cp_ref2");
        TestApi.User outsider = kit.user("cp_out");
        List<Team> teams = new ArrayList<>();
        for (int i = 0; i < 4; i++) {
            teams.add(kit.team(activity, "cp_vb" + i, 1));
        }
        UUID tournament = kit.tournament(organiser, activity, "KNOCKOUT", null, null);
        kit.registerAll(tournament, teams);
        kit.start(tournament, organiser).andExpect(status().isOk());
        JsonNode drawn = kit.view(tournament, organiser);
        JsonNode semiOne = kit.knockout(drawn, 1, 1);
        JsonNode semiTwo = kit.knockout(drawn, 1, 2);
        UUID first = id(semiOne);
        UUID second = id(semiTwo);
        Team firstHome = byId(teams, semiOne.get("homeTeamId").asText());
        Team secondHome = byId(teams, semiTwo.get("homeTeamId").asText());

        // Only the organiser assigns referees, and a referee plays for neither team.
        kit.assignReferee(tournament, first, firstHome.owner(), refereeOne)
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("TOURNAMENT_ORGANISER_ONLY"));
        kit.assignReferee(tournament, first, organiser, firstHome.players().get(0))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code").value("REFEREE_CONFLICT"));
        kit.assignReferee(tournament, first, organiser, refereeOne)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.refereeUserId").value(refereeOne.id().toString()))
                .andExpect(jsonPath("$.refereeUsername").value(refereeOne.username()));
        kit.assignReferee(tournament, second, organiser, refereeTwo).andExpect(status().isOk());

        // AC-17: a referee who is not assigned to the fixture gets 403 on score submission, and nothing is stored.
        kit.submit(tournament, first, refereeTwo, 2, 0)
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FIXTURE_OFFICIALS_ONLY"));
        kit.submit(tournament, first, outsider, 2, 0)
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FIXTURE_OFFICIALS_ONLY"));
        kit.submit(tournament, first, firstHome.players().get(0), 2, 0)
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FIXTURE_OFFICIALS_ONLY"));
        kit.submit(tournament, first, secondHome.owner(), 2, 0)
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FIXTURE_OFFICIALS_ONLY"));
        assertThat(kit.count("SELECT COUNT(*) FROM fixture_results WHERE fixture_id = ?", first)).isZero();

        // The assigned referee submits; only the assigned referee or the organiser confirms.
        kit.submit(tournament, first, refereeOne, 2, 0).andExpect(status().isOk());
        for (TestApi.User notAllowed : List.of(refereeTwo, firstHome.owner(), secondHome.owner(), outsider)) {
            kit.confirm(tournament, first, notAllowed)
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.code").value("RESULT_CONFIRM_FORBIDDEN"));
        }
        assertThat(kit.changesFor(first)).isZero();
        JsonNode refereeView = kit.view(tournament, refereeOne);
        assertThat(kit.fixtures(refereeView, f -> id(f).equals(first)).get(0).get("viewerRoles").toString())
                .isEqualTo("[\"REFEREE\"]");
        assertThat(kit.fixtures(refereeView, f -> id(f).equals(second)).get(0).get("viewerRoles").size()).isZero();
        kit.confirm(tournament, first, refereeOne)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.verifiedByUserId").value(refereeOne.id().toString()));

        // The organiser may confirm a fixture that has a referee; the team that submitted may not.
        kit.submit(tournament, second, secondHome.owner(), 1, 0).andExpect(status().isOk());
        kit.confirm(tournament, second, secondHome.owner()).andExpect(status().isForbidden());
        kit.confirm(tournament, second, organiser).andExpect(status().isOk());

        // The final has no referee yet: a referee of another fixture cannot touch it until assigned.
        UUID finalId = id(kit.knockout(kit.view(tournament, organiser), 2, 1));
        kit.submit(tournament, finalId, refereeOne, 3, 1)
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FIXTURE_OFFICIALS_ONLY"));
        kit.assignReferee(tournament, finalId, organiser, refereeOne).andExpect(status().isOk());
        kit.submit(tournament, finalId, refereeOne, 3, 1).andExpect(status().isOk());
        kit.confirm(tournament, finalId, refereeOne).andExpect(status().isOk());
        JsonNode done = kit.view(tournament, outsider);
        assertThat(done.get("status").asText()).isEqualTo("COMPLETED");
        assertThat(done.get("championTeamId").asText()).isEqualTo(firstHome.id().toString());
        kit.assignReferee(tournament, finalId, organiser, refereeTwo)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("FIXTURE_NOT_READY"));

        // Someone blocked by the organiser cannot see the tournament at all.
        kit.send(post("/v1/blocks"), organiser, "{\"userId\":\"" + outsider.id() + "\"}")
                .andExpect(status().is2xxSuccessful());
        kit.send(get("/v1/tournaments/{id}", tournament), outsider).andExpect(status().isNotFound());
        kit.send(get("/v1/tournaments").param("activitySlug", activity), outsider)
                .andExpect(jsonPath("$[?(@.id == '%s')]".formatted(tournament), hasSize(0)));
    }

    @Test
    void groupsThenKnockoutFromRegistrationToChampion() throws Exception {
        String activity = "football";
        TestApi.User organiser = kit.user("cp_org");
        List<Team> teams = new ArrayList<>();
        for (int i = 0; i < 6; i++) {
            teams.add(kit.team(activity, "cp_g" + i, 0));
        }
        UUID tournament = kit.tournament(organiser, activity, "GROUPS_KNOCKOUT", 2, 2);

        // Registration: only the team's owner or captain, only teams of this activity, twice changes nothing.
        kit.register(tournament, organiser, teams.get(0).id()).andExpect(status().isForbidden());
        Team tennis = kit.team("tennis", "cp_tn", 0);
        kit.register(tournament, tennis.owner(), tennis.id()).andExpect(status().isUnprocessableEntity());
        kit.registerAll(tournament, teams);
        kit.register(tournament, teams.get(0).owner(), teams.get(0).id())
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.teams", hasSize(6)));
        kit.start(tournament, teams.get(0).owner())
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("TOURNAMENT_ORGANISER_ONLY"));
        UUID tooSmall = kit.tournament(organiser, activity, "GROUPS_KNOCKOUT", 2, 2);
        kit.registerAll(tooSmall, teams.subList(0, 4));
        kit.start(tooSmall, organiser)
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code").value("TOURNAMENT_SETUP_INVALID"));

        // Seeding follows the current season rating, then registration order: the last team registered is rated
        // highest, so it is seed 1; the others keep their registration order.
        // (Stored as a carried-over rating, with its audit row, as a season start would write it.)
        UUID season = kit.activeSeason(activity);
        jdbcTemplate.update("""
                INSERT INTO competitor_ratings
                    (season_id, subject_type, subject_id, rating, games_played, wins, draws, losses, updated_at)
                VALUES (?, 'TEAM', ?, 1100, 0, 0, 0, 0, CURRENT_TIMESTAMP)
                """, season, teams.get(5).id());
        jdbcTemplate.update("""
                INSERT INTO rating_changes
                    (id, season_id, subject_type, subject_id, reason, result_id, rating_before, rating_after, created_at)
                VALUES (?, ?, 'TEAM', ?, 'SEASON_START', NULL, 1000, 1100, CURRENT_TIMESTAMP)
                """, UUID.randomUUID(), season, teams.get(5).id());
        JsonNode started = kit.json(kit.start(tournament, organiser)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("GROUP_STAGE")));
        Map<Integer, UUID> seed = new HashMap<>();
        Map<Integer, String> group = new HashMap<>();
        started.get("teams").forEach(team -> {
            seed.put(team.get("seed").asInt(), UUID.fromString(team.get("teamId").asText()));
            group.put(team.get("seed").asInt(), team.get("groupLabel").asText());
        });
        assertThat(seed.get(1)).isEqualTo(teams.get(5).id());
        for (int i = 0; i < 5; i++) {
            assertThat(seed.get(i + 2)).isEqualTo(teams.get(i).id());
        }
        // Snake seeding: A = seeds 1, 4, 5 and B = seeds 2, 3, 6.
        assertThat(List.of(group.get(1), group.get(4), group.get(5))).containsOnly("A");
        assertThat(List.of(group.get(2), group.get(3), group.get(6))).containsOnly("B");
        // A round robin per group of three: three games each, one team resting in every round; no knockout yet.
        assertThat(kit.fixtures(started, f -> "GROUP".equals(f.get("stage").asText()))).hasSize(6);
        assertThat(kit.fixtures(started, f -> "KNOCKOUT".equals(f.get("stage").asText()))).isEmpty();
        for (String label : List.of("A", "B")) {
            List<JsonNode> games = kit.fixtures(started, f -> label.equals(f.get("groupLabel").asText()));
            assertThat(games.stream().map(f -> f.get("round").asInt()).distinct().count()).isEqualTo(3);
            assertThat(games).allMatch(f -> "READY".equals(f.get("status").asText()));
        }
        kit.start(tournament, organiser)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("TOURNAMENT_NOT_OPEN"));
        Team late = kit.team(activity, "cp_late", 0);
        kit.register(tournament, late.owner(), late.id())
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("TOURNAMENT_NOT_OPEN"));

        // Group A ends in a three-way tie on points; head-to-head goal difference orders it: 4, 1, 5.
        playBetween(started, tournament, organiser, seed.get(1), seed.get(4), 1, 0);
        playBetween(started, tournament, organiser, seed.get(4), seed.get(5), 3, 0);
        playBetween(started, tournament, organiser, seed.get(5), seed.get(1), 1, 0);
        // Group B: seed 2 wins both; 3 and 6 draw and are level on everything, so the better seed (3) is second.
        playBetween(started, tournament, organiser, seed.get(2), seed.get(3), 2, 0);
        playBetween(started, tournament, organiser, seed.get(2), seed.get(6), 2, 0);
        JsonNode beforeLastGroupGame = kit.view(tournament, organiser);
        assertThat(beforeLastGroupGame.get("status").asText()).isEqualTo("GROUP_STAGE");
        kit.play(tournament, id(kit.between(started, seed.get(3), seed.get(6))), organiser, 1, 1);

        JsonNode knockout = kit.view(tournament, organiser);
        assertThat(knockout.get("status").asText()).isEqualTo("KNOCKOUT");
        JsonNode groupA = knockout.get("groups").get(0);
        JsonNode groupB = knockout.get("groups").get(1);
        assertThat(groupA.get("label").asText()).isEqualTo("A");
        assertThat(teamsOf(groupA)).containsExactly(seed.get(4), seed.get(1), seed.get(5));
        assertThat(pointsOf(groupA)).containsExactly(3, 3, 3);
        assertThat(teamsOf(groupB)).containsExactly(seed.get(2), seed.get(3), seed.get(6));
        assertThat(pointsOf(groupB)).containsExactly(6, 1, 1);
        assertThat(groupA.get("rows").get(1).get("qualifies").asBoolean()).isTrue();
        assertThat(groupA.get("rows").get(2).get("qualifies").asBoolean()).isFalse();
        assertThat(groupB.get("rows").get(0).get("goalDifference").asInt()).isEqualTo(4);

        // Knockout: A1 v B2 and B1 v A2, and the final waits for both winners.
        JsonNode semiOne = kit.knockout(knockout, 1, 1);
        JsonNode semiTwo = kit.knockout(knockout, 1, 2);
        JsonNode finalFixture = kit.knockout(knockout, 2, 1);
        assertThat(kit.fixtures(knockout, f -> "KNOCKOUT".equals(f.get("stage").asText()))).hasSize(3);
        assertThat(semiOne.get("homeTeamId").asText()).isEqualTo(seed.get(4).toString());
        assertThat(semiOne.get("awayTeamId").asText()).isEqualTo(seed.get(3).toString());
        assertThat(semiTwo.get("homeTeamId").asText()).isEqualTo(seed.get(2).toString());
        assertThat(semiTwo.get("awayTeamId").asText()).isEqualTo(seed.get(1).toString());
        assertThat(finalFixture.get("status").asText()).isEqualTo("WAITING");
        kit.submit(tournament, id(finalFixture), organiser, 1, 0)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("FIXTURE_NOT_READY"));
        kit.submit(tournament, id(semiOne), organiser, 1, 1)
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code").value("KNOCKOUT_DRAW_NOT_ALLOWED"));

        kit.play(tournament, id(semiOne), organiser, 2, 1);
        JsonNode halfway = kit.knockout(kit.view(tournament, organiser), 2, 1);
        assertThat(halfway.get("homeTeamId").asText()).isEqualTo(seed.get(4).toString());
        assertThat(halfway.get("awayTeamId").isNull()).isTrue();
        assertThat(halfway.get("status").asText()).isEqualTo("WAITING");
        kit.play(tournament, id(semiTwo), organiser, 0, 1);
        JsonNode readyFinal = kit.knockout(kit.view(tournament, organiser), 2, 1);
        assertThat(readyFinal.get("status").asText()).isEqualTo("READY");
        assertThat(readyFinal.get("awayTeamId").asText()).isEqualTo(seed.get(1).toString());
        kit.play(tournament, id(readyFinal), organiser, 0, 2);

        JsonNode done = kit.view(tournament, organiser);
        assertThat(done.get("status").asText()).isEqualTo("COMPLETED");
        assertThat(done.get("championTeamId").asText()).isEqualTo(seed.get(1).toString());
        kit.send(get("/v1/tournaments").param("activitySlug", activity), organiser)
                .andExpect(jsonPath("$[?(@.id == '%s' && @.status == 'COMPLETED' && @.teamCount == 6)]"
                        .formatted(tournament), hasSize(1)));
        kit.submit(tournament, id(semiOne), organiser, 2, 1)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("RESULT_ALREADY_VERIFIED"));
        // Nine verified games, each changing the two team ratings once.
        assertThat(kit.count("""
                SELECT COUNT(*) FROM rating_changes c JOIN fixture_results r ON r.id = c.result_id
                JOIN tournament_fixtures f ON f.id = r.fixture_id
                WHERE f.tournament_id = ? AND c.subject_type = 'TEAM'
                """, tournament)).isEqualTo(18);
        kit.assertHistoryExplainsRatings(kit.activeSeason(activity));
    }

    @Test
    void knockoutByesSendTheBestSeedsStraightToTheSecondRound() throws Exception {
        String activity = "counter-strike-2";
        TestApi.User organiser = kit.user("cp_org");
        List<Team> teams = new ArrayList<>();
        for (int i = 0; i < 5; i++) {
            teams.add(kit.team(activity, "cp_ko" + i, 0));
        }
        UUID tournament = kit.tournament(organiser, activity, "KNOCKOUT", null, null);
        kit.registerAll(tournament, teams);
        JsonNode started = kit.json(kit.start(tournament, organiser).andExpect(status().isOk()));
        UUID[] seed = new UUID[6];
        started.get("teams").forEach(team ->
                seed[team.get("seed").asInt()] = UUID.fromString(team.get("teamId").asText()));

        // Five teams: a bracket of eight, byes for seeds 1, 2 and 3; only 4 v 5 is played in round one.
        assertThat(kit.fixtures(started, f -> true)).hasSize(4 + 2 + 1);
        JsonNode byeOne = kit.knockout(started, 1, 1);
        assertThat(byeOne.get("status").asText()).isEqualTo("BYE");
        assertThat(byeOne.get("homeTeamId").asText()).isEqualTo(seed[1].toString());
        assertThat(byeOne.get("awayTeamId").isNull()).isTrue();
        assertThat(byeOne.get("winnerTeamId").asText()).isEqualTo(seed[1].toString());
        JsonNode playIn = kit.knockout(started, 1, 2);
        assertThat(playIn.get("status").asText()).isEqualTo("READY");
        assertThat(playIn.get("homeTeamId").asText()).isEqualTo(seed[4].toString());
        assertThat(playIn.get("awayTeamId").asText()).isEqualTo(seed[5].toString());
        assertThat(kit.knockout(started, 1, 3).get("status").asText()).isEqualTo("BYE");
        assertThat(kit.knockout(started, 1, 4).get("status").asText()).isEqualTo("BYE");
        JsonNode quarterOne = kit.knockout(started, 2, 1);
        assertThat(quarterOne.get("status").asText()).isEqualTo("WAITING");
        assertThat(quarterOne.get("homeTeamId").asText()).isEqualTo(seed[1].toString());
        JsonNode quarterTwo = kit.knockout(started, 2, 2);
        assertThat(quarterTwo.get("status").asText()).isEqualTo("READY");
        assertThat(quarterTwo.get("homeTeamId").asText()).isEqualTo(seed[2].toString());
        assertThat(quarterTwo.get("awayTeamId").asText()).isEqualTo(seed[3].toString());

        // Byes and waiting fixtures take no result and no referee.
        kit.submit(tournament, id(byeOne), organiser, 1, 0)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("FIXTURE_NOT_READY"));
        kit.submit(tournament, id(quarterOne), organiser, 1, 0)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("FIXTURE_NOT_READY"));
        kit.assignReferee(tournament, id(byeOne), organiser, kit.user("cp_ref"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("FIXTURE_NOT_READY"));

        // Seed 5 wins the play-in and meets seed 1.
        kit.play(tournament, id(playIn), organiser, 0, 2);
        JsonNode advanced = kit.knockout(kit.view(tournament, organiser), 2, 1);
        assertThat(advanced.get("status").asText()).isEqualTo("READY");
        assertThat(advanced.get("awayTeamId").asText()).isEqualTo(seed[5].toString());
    }

    @Test
    void seasonsCarryRatingsOverAndAnEndedSeasonFreezesRatings() throws Exception {
        String activity = "table-tennis";
        TestApi.User admin = kit.superAdmin();
        TestApi.User organiser = kit.user("cp_org");
        kit.send(post("/v1/admin/seasons"), organiser,
                        "{\"activitySlug\":\"%s\",\"name\":\"Nope\",\"carryOverPercent\":50}".formatted(activity))
                .andExpect(status().isForbidden());
        kit.send(post("/v1/admin/seasons"), admin,
                        "{\"activitySlug\":\"no-such-sport\",\"name\":\"Nope\",\"carryOverPercent\":50}")
                .andExpect(status().isNotFound());
        kit.send(post("/v1/admin/seasons"), admin,
                        "{\"activitySlug\":\"%s\",\"name\":\"Nope\",\"carryOverPercent\":101}".formatted(activity))
                .andExpect(status().isBadRequest());
        UUID spring = startSeason(admin, activity, "Spring", 50);

        List<Team> teams = new ArrayList<>();
        for (int i = 0; i < 4; i++) {
            teams.add(kit.team(activity, "cp_tt" + i, 0));
        }
        UUID tournament = kit.tournament(organiser, activity, "KNOCKOUT", null, null);
        kit.registerAll(tournament, teams);
        JsonNode drawn = kit.json(kit.start(tournament, organiser).andExpect(status().isOk()));
        JsonNode semiOne = kit.knockout(drawn, 1, 1);
        JsonNode semiTwo = kit.knockout(drawn, 1, 2);
        UUID winner = UUID.fromString(semiOne.get("homeTeamId").asText());
        UUID loser = UUID.fromString(semiOne.get("awayTeamId").asText());
        kit.play(tournament, id(semiOne), organiser, 3, 0);
        assertThat(kit.ratingIn(spring, "TEAM", winner)).isEqualTo(1016);
        assertThat(kit.ratingIn(spring, "TEAM", loser)).isEqualTo(984);

        // A new season with 50 % carry-over: 1016 -> 1008 and 984 -> 992. The old season keeps its ratings.
        UUID summer = startSeason(admin, activity, "Summer", 50);
        assertThat(kit.ratingIn(summer, "TEAM", winner)).isEqualTo(1008);
        assertThat(kit.ratingIn(summer, "TEAM", loser)).isEqualTo(992);
        assertThat(kit.ratingIn(spring, "TEAM", winner)).isEqualTo(1016);
        assertThat(kit.count("""
                SELECT COUNT(*) FROM rating_changes WHERE season_id = ? AND subject_id = ? AND reason = 'SEASON_START'
                  AND rating_before = 1016 AND rating_after = 1008
                """, summer, winner)).isEqualTo(1);
        assertThat(kit.count("""
                SELECT COUNT(*) FROM competitor_ratings WHERE season_id = ? AND subject_id = ? AND games_played = 0
                """, summer, winner)).isEqualTo(1);
        kit.send(get("/v1/seasons").param("activitySlug", activity), organiser)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value(summer.toString()))
                .andExpect(jsonPath("$[0].status").value("ACTIVE"))
                .andExpect(jsonPath("$[0].carryOverPercent").value(50))
                .andExpect(jsonPath("$[1].id").value(spring.toString()))
                .andExpect(jsonPath("$[1].status").value("ENDED"))
                .andExpect(jsonPath("$[1].endedAt").isNotEmpty());
        kit.assertHistoryExplainsRatings(summer);

        // Ending the season explicitly: no active season, so no result can be verified or change a rating.
        kit.send(post("/v1/admin/seasons/{id}/end", summer), organiser).andExpect(status().isForbidden());
        kit.send(post("/v1/admin/seasons/{id}/end", summer), admin)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ENDED"));
        kit.send(post("/v1/admin/seasons/{id}/end", summer), admin)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("SEASON_ALREADY_ENDED"));
        UUID second = id(semiTwo);
        kit.submit(tournament, second, organiser, 2, 1).andExpect(status().isOk());
        kit.confirm(tournament, second, organiser)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("NO_ACTIVE_SEASON"));
        assertThat(kit.changesFor(second)).isZero();
        assertThat(jdbcTemplate.queryForObject("SELECT status FROM fixture_results WHERE fixture_id = ?",
                String.class, second)).isEqualTo("SUBMITTED");
        kit.send(get("/v1/ratings/leaderboard").param("activitySlug", activity), organiser)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.seasonId").isEmpty())
                .andExpect(jsonPath("$.entries", hasSize(0)));

        // A full reset (0 % carry-over) from the ended season: everyone starts again at 1000.
        UUID autumn = startSeason(admin, activity, "Autumn", 0);
        assertThat(kit.ratingIn(autumn, "TEAM", winner)).isEqualTo(1000);
        assertThat(kit.ratingIn(autumn, "TEAM", loser)).isEqualTo(1000);
        assertThat(kit.ratingIn(summer, "TEAM", winner)).isEqualTo(1008);
        kit.confirm(tournament, second, organiser).andExpect(status().isOk());
        UUID secondWinner = UUID.fromString(semiTwo.get("homeTeamId").asText());
        assertThat(kit.ratingIn(autumn, "TEAM", secondWinner)).isEqualTo(1016);
        assertThat(jdbcTemplate.queryForObject(
                "SELECT season_id FROM fixture_results WHERE fixture_id = ?", UUID.class, second)).isEqualTo(autumn);
        kit.assertHistoryExplainsRatings(autumn);
    }

    @Test
    void officialsWhoPlayForATeamCannotVerifyOrDecideItsResult() throws Exception {
        String activity = "padel";
        Team organisersTeam = kit.team(activity, "cp_pad_org", 0);
        TestApi.User organiser = organisersTeam.owner();
        Team other = kit.team(activity, "cp_pad", 0);
        TestApi.User referee = kit.user("cp_ref");
        TestApi.User blockedReferee = kit.user("cp_bref");
        TestApi.User admin = kit.superAdmin();
        UUID tournament = kit.tournament(organiser, activity, "KNOCKOUT", null, null);
        kit.registerAll(tournament, List.of(organisersTeam, other));
        kit.start(tournament, organiser).andExpect(status().isOk());
        UUID finalId = id(kit.knockout(kit.view(tournament, organiser), 1, 1));

        // The organiser plays in the final: they may enter the score, but not verify it.
        kit.submit(tournament, finalId, organiser, 2, 0).andExpect(status().isOk());
        kit.confirm(tournament, finalId, organiser)
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("OFFICIAL_PLAYS_IN_FIXTURE"));
        assertThat(kit.changesFor(finalId)).isZero();

        // A referee blocked by either team's owner cannot be assigned.
        kit.send(post("/v1/blocks"), other.owner(), "{\"userId\":\"" + blockedReferee.id() + "\"}")
                .andExpect(status().is2xxSuccessful());
        kit.assignReferee(tournament, finalId, organiser, blockedReferee).andExpect(status().isNotFound());

        // A referee who joins one of the teams after being assigned is caught when confirming.
        kit.assignReferee(tournament, finalId, organiser, referee).andExpect(status().isOk());
        kit.api().selectActivities(referee, activity);
        kit.api().addTeamMember(other.id(), other.owner(), referee);
        kit.confirm(tournament, finalId, referee)
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("OFFICIAL_PLAYS_IN_FIXTURE"));
        assertThat(kit.changesFor(finalId)).isZero();

        // The other team disputes; the organiser cannot decide it, a neutral super admin can.
        kit.dispute(tournament, finalId, other.owner()).andExpect(status().isCreated());
        kit.review(tournament, finalId, organiser)
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("OFFICIAL_PLAYS_IN_FIXTURE"));
        kit.review(tournament, finalId, admin).andExpect(status().isOk());
        kit.reject(tournament, finalId, organiser)
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("OFFICIAL_PLAYS_IN_FIXTURE"));
        kit.resolve(tournament, finalId, admin, 0, 1)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.winnerTeamId").value(other.id().toString()));
        // Two teams and three players (the other team now has its owner and the former referee).
        assertThat(kit.changesFor(finalId)).isEqualTo(2 + 3);
        assertThat(kit.view(tournament, organiser).get("championTeamId").asText()).isEqualTo(other.id().toString());
    }

    private UUID startSeason(TestApi.User admin, String activity, String name, int carryOver) throws Exception {
        JsonNode season = kit.json(kit.send(post("/v1/admin/seasons"), admin, """
                        {"activitySlug":"%s","name":"%s","carryOverPercent":%d}
                        """.formatted(activity, name, carryOver))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("ACTIVE")));
        return id(season);
    }

    /** Plays the group game between two teams: {@code first} scores {@code firstGoals}, whether home or away. */
    private void playBetween(JsonNode tournament, UUID tournamentId, TestApi.User organiser, UUID first, UUID second,
            int firstGoals, int secondGoals) throws Exception {
        JsonNode fixture = kit.between(tournament, first, second);
        boolean firstAtHome = fixture.get("homeTeamId").asText().equals(first.toString());
        kit.play(tournamentId, id(fixture), organiser,
                firstAtHome ? firstGoals : secondGoals, firstAtHome ? secondGoals : firstGoals);
    }

    private static List<UUID> teamsOf(JsonNode group) {
        List<UUID> ids = new ArrayList<>();
        group.get("rows").forEach(row -> ids.add(UUID.fromString(row.get("teamId").asText())));
        return ids;
    }

    private static List<Integer> pointsOf(JsonNode group) {
        List<Integer> points = new ArrayList<>();
        group.get("rows").forEach(row -> points.add(row.get("points").asInt()));
        return points;
    }

    private static Team byId(List<Team> teams, String id) {
        return teams.stream().filter(team -> team.id().toString().equals(id)).findFirst().orElseThrow();
    }
}
