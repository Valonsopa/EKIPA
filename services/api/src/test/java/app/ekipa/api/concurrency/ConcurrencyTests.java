package app.ekipa.api.concurrency;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import app.ekipa.api.support.TestApi;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/**
 * Many people acting at the same moment (AC-02, AC-07). Each test releases all requests together and then
 * checks the database: capacity is never exceeded and nobody ends up with two memberships or a roster
 * place on a team they left. Subclasses choose the database.
 */
public abstract class ConcurrencyTests {
    private static final int PARALLEL = 8;

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private JdbcTemplate jdbcTemplate;

    private TestApi api;

    @BeforeEach
    void setUpApi() {
        api = new TestApi(mockMvc, objectMapper, jdbcTemplate);
    }

    @Test
    void parallelJoinsNeverPutMorePlayersInAMatchThanItHasPlaces() throws Exception {
        String activity = "counter-strike-2";
        TestApi.User owner = player("cc_owner", activity);
        List<TestApi.User> joiners = new ArrayList<>();
        for (int i = 0; i < PARALLEL; i++) {
            joiners.add(player("cc_join", activity));
        }
        Instant start = Instant.now().plus(Duration.ofHours(2)).truncatedTo(ChronoUnit.SECONDS);
        UUID matchId = api.createdId(post("/v1/matches"), owner, """
                {"activitySlug":"%s","title":"Last places","description":"Parallel joins",
                 "startAt":"%s","endAt":"%s","maxPlayers":3}
                """.formatted(activity, start, start.plus(Duration.ofMinutes(90))));

        List<Integer> statuses = runTogether(joiners.stream()
                .<Callable<Integer>>map(joiner -> () -> statusOf(post("/v1/matches/{id}/join", matchId), joiner))
                .toList());

        assertThat(statuses).filteredOn(code -> code == 200).hasSize(2);
        assertThat(statuses).filteredOn(code -> code == 409).hasSize(PARALLEL - 2);
        assertThat(count("SELECT COUNT(*) FROM match_participants WHERE match_id = ?", matchId)).isEqualTo(3);
        assertThat(jdbcTemplate.queryForObject("SELECT status FROM matches WHERE id = ?", String.class, matchId))
                .isEqualTo("FULL");

        // The match is now full: a second wave of joins is refused without changing the count.
        List<TestApi.User> late = new ArrayList<>();
        for (int i = 0; i < 4; i++) {
            late.add(player("cc_late", activity));
        }
        List<Integer> lateStatuses = runTogether(late.stream()
                .<Callable<Integer>>map(joiner -> () -> statusOf(post("/v1/matches/{id}/join", matchId), joiner))
                .toList());
        assertThat(lateStatuses).containsOnly(409);
        assertThat(count("SELECT COUNT(*) FROM match_participants WHERE match_id = ?", matchId)).isEqualTo(3);
    }

    @Test
    void parallelInvitationAcceptsGiveAtMostOneOfficialTeamPerActivity() throws Exception {
        String activity = "football";
        TestApi.User player = player("cc_player", activity);
        List<UUID> invitations = new ArrayList<>();
        for (int i = 0; i < 4; i++) {
            TestApi.User owner = player("cc_towner", activity);
            api.grantCreatorLicense(owner, activity);
            UUID teamId = api.createTeam(owner, activity, "Parallel " + suffix());
            invitations.add(api.createdId(post("/v1/teams/{id}/invitations", teamId), owner,
                    "{\"userId\":\"" + player.id() + "\"}"));
        }
        // Every invitation twice: different teams and the same invitation race each other.
        List<Callable<Integer>> accepts = new ArrayList<>();
        for (UUID invitation : invitations) {
            accepts.add(() -> statusOf(post("/v1/teams/invitations/{id}/accept", invitation), player));
            accepts.add(() -> statusOf(post("/v1/teams/invitations/{id}/accept", invitation), player));
        }

        List<Integer> statuses = runTogether(accepts);

        assertThat(statuses).filteredOn(code -> code == 204).hasSize(1);
        assertThat(statuses).filteredOn(code -> code == 409).hasSize(accepts.size() - 1);
        assertThat(count("""
                SELECT COUNT(*) FROM official_team_memberships WHERE user_id = ? AND activity_slug = ?
                """, player.id(), activity)).isEqualTo(1);
        assertThat(count("""
                SELECT COUNT(*) FROM official_team_invitations WHERE invitee_user_id = ? AND status = 'ACCEPTED'
                """, player.id())).isEqualTo(1);
    }

    @Test
    void parallelAcceptsOfOneChallengeLockTheRosterOnce() throws Exception {
        Teams teams = teams();
        UUID matchId = challenge(teams.homeOwner(), teams.home(), teams.away(), Duration.ofDays(1));

        List<Integer> statuses = runTogether(List.of(
                () -> statusOf(post("/v1/team-matches/{id}/accept", matchId), teams.awayOwner()),
                () -> statusOf(post("/v1/team-matches/{id}/accept", matchId), teams.awayCaptain())));

        assertThat(statuses).containsExactlyInAnyOrder(200, 409);
        assertThat(count("SELECT COUNT(*) FROM team_match_roster WHERE team_match_id = ?", matchId))
                .isEqualTo(count("""
                        SELECT COUNT(*) FROM official_team_memberships WHERE team_id IN (?, ?)
                        """, teams.home(), teams.away()));
    }

    @Test
    void parallelAcceptsOfOverlappingChallengesConfirmOnlyOneMatchPerTeam() throws Exception {
        Teams teams = teams();
        List<UUID> challenges = new ArrayList<>();
        challenges.add(challenge(teams.homeOwner(), teams.home(), teams.away(), Duration.ofDays(1)));
        for (int i = 0; i < 3; i++) {
            TestApi.User otherOwner = player("cc_other", "football");
            api.grantCreatorLicense(otherOwner, "football");
            UUID other = api.createTeam(otherOwner, "football", "Other " + suffix());
            challenges.add(challenge(otherOwner, other, teams.away(), Duration.ofDays(1).plusMinutes(15L * (i + 1))));
        }

        List<Integer> statuses = runTogether(challenges.stream()
                .<Callable<Integer>>map(id -> () -> statusOf(post("/v1/team-matches/{id}/accept", id), teams.awayOwner()))
                .toList());

        assertThat(statuses).filteredOn(code -> code == 200).hasSize(1);
        assertThat(statuses).filteredOn(code -> code == 409).hasSize(challenges.size() - 1);
        assertThat(count("""
                SELECT COUNT(*) FROM team_matches
                WHERE (home_team_id = ? OR away_team_id = ?) AND status = 'CONFIRMED'
                """, teams.away(), teams.away())).isEqualTo(1);
    }

    @Test
    void aPlayerLeavingWhileTheRosterLocksIsEitherOffTheRosterOrStillInTheTeam() throws Exception {
        for (int round = 0; round < 3; round++) {
            Teams teams = teams();
            UUID matchId = challenge(teams.homeOwner(), teams.home(), teams.away(), Duration.ofDays(1));

            List<Integer> statuses = runTogether(List.of(
                    () -> statusOf(post("/v1/teams/{id}/leave", teams.away()), teams.awayPlayer()),
                    () -> statusOf(post("/v1/team-matches/{id}/accept", matchId), teams.awayOwner())));

            assertThat(statuses.get(1)).isEqualTo(200);
            boolean onRoster = count("""
                    SELECT COUNT(*) FROM team_match_roster WHERE team_match_id = ? AND user_id = ?
                    """, matchId, teams.awayPlayer().id()) == 1;
            boolean member = count("""
                    SELECT COUNT(*) FROM official_team_memberships WHERE team_id = ? AND user_id = ?
                    """, teams.away(), teams.awayPlayer().id()) == 1;
            if (statuses.get(0) == 204) {
                assertThat(onRoster).as("left before the lock, so not on the roster").isFalse();
                assertThat(member).isFalse();
            } else {
                assertThat(statuses.get(0)).isEqualTo(409);
                assertThat(onRoster).as("locked in, so on the roster").isTrue();
                assertThat(member).isTrue();
            }
            // Every locked roster place belongs to a current member of that team.
            assertThat(count("""
                    SELECT COUNT(*) FROM team_match_roster r
                    WHERE r.team_match_id = ? AND NOT EXISTS (
                        SELECT 1 FROM official_team_memberships m WHERE m.team_id = r.team_id AND m.user_id = r.user_id)
                    """, matchId)).isZero();
        }
    }

    private record Teams(
            UUID home, UUID away, TestApi.User homeOwner, TestApi.User awayOwner,
            TestApi.User awayCaptain, TestApi.User awayPlayer) {
    }

    private Teams teams() throws Exception {
        String activity = "football";
        TestApi.User homeOwner = player("cc_home", activity);
        TestApi.User homePlayer = player("cc_hp", activity);
        TestApi.User awayOwner = player("cc_away", activity);
        TestApi.User awayCaptain = player("cc_ac", activity);
        TestApi.User awayPlayer = player("cc_ap", activity);
        api.grantCreatorLicense(homeOwner, activity);
        api.grantCreatorLicense(awayOwner, activity);
        UUID home = api.createTeam(homeOwner, activity, "Home " + suffix());
        UUID away = api.createTeam(awayOwner, activity, "Away " + suffix());
        api.addTeamMember(home, homeOwner, homePlayer);
        api.addTeamMember(away, awayOwner, awayCaptain);
        api.addTeamMember(away, awayOwner, awayPlayer);
        mockMvc.perform(post("/v1/teams/{id}/members/{memberId}/role", away, awayCaptain.id())
                        .header("Authorization", awayOwner.bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"role\":\"CAPTAIN\"}"))
                .andExpect(status().isNoContent());
        return new Teams(home, away, homeOwner, awayOwner, awayCaptain, awayPlayer);
    }

    private UUID challenge(TestApi.User owner, UUID home, UUID away, Duration fromNow) throws Exception {
        Instant start = Instant.now().plus(fromNow).truncatedTo(ChronoUnit.SECONDS);
        return api.createdId(post("/v1/team-matches"), owner, """
                {"homeTeamId":"%s","awayTeamId":"%s","startAt":"%s","endAt":"%s"}
                """.formatted(home, away, start, start.plus(Duration.ofMinutes(90))));
    }

    private TestApi.User player(String prefix, String activity) throws Exception {
        TestApi.User user = api.verifiedUser(prefix);
        api.selectActivities(user, activity);
        return user;
    }

    private int statusOf(MockHttpServletRequestBuilder request, TestApi.User user) throws Exception {
        return mockMvc.perform(request.header("Authorization", user.bearer())).andReturn().getResponse().getStatus();
    }

    /** Starts every call at the same moment and returns the HTTP statuses in the same order. */
    private static List<Integer> runTogether(List<Callable<Integer>> calls) throws Exception {
        CountDownLatch ready = new CountDownLatch(calls.size());
        CountDownLatch start = new CountDownLatch(1);
        ExecutorService executor = Executors.newFixedThreadPool(calls.size());
        try {
            List<Future<Integer>> futures = new ArrayList<>();
            for (Callable<Integer> call : calls) {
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
            List<Integer> statuses = new ArrayList<>();
            for (Future<Integer> future : futures) {
                statuses.add(future.get(60, TimeUnit.SECONDS));
            }
            return statuses;
        } finally {
            executor.shutdownNow();
        }
    }

    private int count(String sql, Object... arguments) {
        Integer count = jdbcTemplate.queryForObject(sql, Integer.class, arguments);
        return count == null ? 0 : count;
    }

    private static String suffix() {
        return UUID.randomUUID().toString().substring(0, 8);
    }
}
