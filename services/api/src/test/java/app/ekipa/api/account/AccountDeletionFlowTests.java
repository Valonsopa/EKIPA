package app.ekipa.api.account;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import app.ekipa.api.auth.LoginRequest;
import app.ekipa.api.support.MutableClock;
import app.ekipa.api.support.TestApi;
import app.ekipa.api.support.TestApi.User;
import app.ekipa.api.teammatch.TeamMatchTestClock;
import app.ekipa.api.tournament.CompetitionKit;
import app.ekipa.api.tournament.CompetitionKit.Team;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/**
 * AC-25: account deletion is requested with the password, waits for the grace period (30 days), can be cancelled,
 * and is then carried out by the scheduled job: personal data is removed or anonymised and every session revoked,
 * while match, tournament and rating history stays exactly as it was. Subclasses choose the database (H2 or real
 * PostgreSQL) and import {@link TeamMatchTestClock}, the clock these tests move forward.
 */
// The upcoming match must still be upcoming after the 30-day grace period, beyond the default 30-day limit.
@org.springframework.test.context.TestPropertySource(properties = "app.match.max-start-ahead=P90D")
public abstract class AccountDeletionFlowTests {
    private static final String ACTIVITY = "football";
    private static final Duration GRACE = Duration.ofDays(30);

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private JdbcTemplate jdbcTemplate;
    @Autowired private MutableClock clock;
    @Autowired private AccountDeletionService accountDeletionService;

    private TestApi api;
    private CompetitionKit kit;

    @BeforeEach
    void setUp() {
        clock.set(Instant.now().truncatedTo(ChronoUnit.SECONDS));
        api = new TestApi(mockMvc, objectMapper, jdbcTemplate);
        kit = new CompetitionKit(mockMvc, objectMapper, jdbcTemplate);
    }

    @AfterEach
    void resetClock() {
        clock.set(Instant.now().truncatedTo(ChronoUnit.SECONDS));
    }

    @Test
    public void deletionNeedsThePasswordCanBeCancelledAndWaitsForTheGracePeriod() throws Exception {
        User user = api.verifiedUser("del_cancel");
        send(get("/v1/me/account-deletion"), user)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("NONE"));
        mockMvc.perform(post("/v1/me/account-deletion").contentType(MediaType.APPLICATION_JSON)
                .content(passwordBody(TestApi.PASSWORD))).andExpect(status().isUnauthorized());

        // The current password confirms the request.
        send(post("/v1/me/account-deletion"), user, passwordBody("Not-the-password-2026"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("PASSWORD_CONFIRMATION_FAILED"));
        send(get("/v1/me/account-deletion"), user).andExpect(jsonPath("$.status").value("NONE"));

        Instant requestedAt = clock.instant();
        send(post("/v1/me/account-deletion"), user, passwordBody(TestApi.PASSWORD))
                .andExpect(status().isAccepted())
                .andExpect(jsonPath("$.status").value("PENDING"))
                .andExpect(jsonPath("$.requestedAt").value(requestedAt.toString()))
                .andExpect(jsonPath("$.scheduledFor").value(requestedAt.plus(GRACE).toString()));
        send(post("/v1/me/account-deletion"), user, passwordBody(TestApi.PASSWORD))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("ACCOUNT_DELETION_ALREADY_REQUESTED"));

        // Cancelled during the grace period: nothing is deleted, even long after the original date.
        send(delete("/v1/me/account-deletion"), user)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CANCELLED"))
                .andExpect(jsonPath("$.cancelledAt").value(clock.instant().toString()));
        send(delete("/v1/me/account-deletion"), user)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("ACCOUNT_DELETION_NOT_REQUESTED"));
        clock.advance(GRACE.plusDays(5));
        accountDeletionService.processDueDeletions();
        assertNotDeleted(user);
        User again = api.login(user);
        send(get("/v1/me"), again).andExpect(status().isOk()).andExpect(jsonPath("$.username").value(user.username()));

        // Requested again: still there one day before the end of the new grace period, and the person can sign in
        // (so they can still cancel).
        send(post("/v1/me/account-deletion"), again, passwordBody(TestApi.PASSWORD))
                .andExpect(status().isAccepted())
                .andExpect(jsonPath("$.status").value("PENDING"))
                .andExpect(jsonPath("$.cancelledAt").value(nullValue()));
        clock.advance(GRACE.minusDays(1));
        accountDeletionService.processDueDeletions();
        assertNotDeleted(user);
        User duringGrace = api.login(user);
        send(get("/v1/me/account-deletion"), duringGrace).andExpect(jsonPath("$.status").value("PENDING"));

        // Cancelling on the last day still wins over the job.
        send(delete("/v1/me/account-deletion"), duringGrace).andExpect(status().isOk());
        clock.advance(Duration.ofDays(2));
        accountDeletionService.processDueDeletions();
        assertNotDeleted(user);
    }

    @Test
    public void afterTheGracePeriodPersonalDataGoesSessionsAreRevokedAndHistoryStaysConsistent() throws Exception {
        // The person to delete owns a team that won a verified tournament final, so their account appears in
        // tournaments, fixtures, results, rosters and rating history.
        User organiser = kit.user("del_org");
        Team home = kit.team(ACTIVITY, "del_home", 1);
        Team away = kit.team(ACTIVITY, "del_away", 1);
        User leaving = home.owner();
        User teammate = home.players().get(0);
        UUID tournament = kit.tournament(organiser, ACTIVITY, "KNOCKOUT", null, null);
        kit.registerAll(tournament, List.of(home, away));
        kit.start(tournament, organiser).andExpect(status().isOk());
        UUID finalId = CompetitionKit.id(kit.knockout(kit.view(tournament, organiser), 1, 1));
        kit.submit(tournament, finalId, leaving, 3, 1).andExpect(status().isOk());
        kit.confirm(tournament, finalId, organiser).andExpect(status().isOk());
        UUID season = kit.activeSeason(ACTIVITY);

        // Personal data and social ties of the person.
        jdbcTemplate.update("UPDATE player_profiles SET city = 'Tetovo', bio = 'Left back' WHERE user_id = ?",
                leaving.id());
        jdbcTemplate.update("INSERT INTO steam_accounts (user_id, steam_id, linked_at) VALUES (?, ?, ?)",
                leaving.id(), String.valueOf(76_561_197_000_000_000L + (long) (Math.random() * 900_000_000L)),
                Timestamp.from(clock.instant()));
        User friend = api.verifiedUser("del_friend");
        send(patch("/v1/me/profile/details"), leaving,
                "{\"languages\":[\"sq\"],\"playStyle\":\"CASUAL\",\"activityPreferences\":[{\"activitySlug\":\"" + ACTIVITY + "\",\"skillLevel\":\"BEGINNER\"}]}")
                .andExpect(status().isOk());
        api.makeFriends(leaving, friend);
        jdbcTemplate.update("INSERT INTO user_blocks (blocker_user_id, blocked_user_id) VALUES (?, ?)",
                leaving.id(), away.owner().id());
        UUID post = api.createPost(leaving, ACTIVITY);
        UUID upcomingMatch = api.createMatch(leaving, ACTIVITY, clock.instant().plus(Duration.ofDays(60)));
        UUID reportByLeaving = UUID.fromString(kit.json(kit.send(post("/v1/reports"), leaving, """
                {"targetType":"USER","targetId":"%s","reasonCode":"SPAM"}
                """.formatted(friend.id())).andExpect(status().isCreated())).get("id").asText());

        Map<String, List<Map<String, Object>>> historyBefore = history(tournament, leaving.id(), home.id());
        assertThat(historyBefore.get("rating_changes")).isNotEmpty();
        assertThat(historyBefore.get("fixture_results")).hasSize(1);

        send(post("/v1/me/account-deletion"), leaving, passwordBody(TestApi.PASSWORD))
                .andExpect(status().isAccepted());

        // Just before the end of the grace period nothing has happened.
        clock.advance(GRACE.minusMinutes(1));
        accountDeletionService.processDueDeletions();
        assertNotDeleted(leaving);

        // The grace period is over. A session opened in the meantime is revoked along with all others.
        clock.advance(Duration.ofMinutes(2));
        User signedIn = api.login(leaving);
        send(get("/v1/me"), signedIn).andExpect(status().isOk());
        assertThat(accountDeletionService.processDueDeletions()).isGreaterThanOrEqualTo(1);

        send(get("/v1/me"), signedIn).andExpect(status().isUnauthorized());
        assertThat(count("SELECT COUNT(*) FROM user_sessions WHERE user_id = ? AND revoked_at IS NULL", leaving.id()))
                .isZero();
        mockMvc.perform(post("/v1/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                new LoginRequest(leaving.username() + "@example.test", TestApi.PASSWORD))))
                .andExpect(status().isUnauthorized());
        assertThat(count("SELECT COUNT(*) FROM account_deletion_requests WHERE user_id = ? AND status = 'COMPLETED'",
                leaving.id())).isEqualTo(1);

        // Personal data is gone; the account id remains as an anonymous placeholder.
        Map<String, Object> account = jdbcTemplate.queryForMap("""
                SELECT u.email, u.email_normalized, u.password_hash, u.deleted_at, p.username, p.display_name,
                       p.city, p.bio, p.visibility
                FROM users u JOIN player_profiles p ON p.user_id = u.id WHERE u.id = ?
                """, leaving.id());
        assertThat((String) account.get("EMAIL")).isEqualTo("deleted-" + leaving.id() + "@deleted.invalid");
        assertThat((String) account.get("EMAIL_NORMALIZED")).doesNotContain(leaving.username());
        assertThat((String) account.get("PASSWORD_HASH")).isEqualTo(AccountDeletionService.UNUSABLE_PASSWORD_HASH);
        assertThat(account.get("DELETED_AT")).isNotNull();
        assertThat((String) account.get("USERNAME")).startsWith("deleted_").doesNotContain(leaving.username());
        assertThat(account.get("DISPLAY_NAME")).isEqualTo(account.get("USERNAME"));
        assertThat(account.get("CITY")).isNull();
        assertThat(account.get("BIO")).isNull();
        assertThat(account.get("VISIBILITY")).isEqualTo("PRIVATE");
        for (String sql : List.of(
                "SELECT COUNT(*) FROM steam_accounts WHERE user_id = ?",
                "SELECT COUNT(*) FROM player_activities WHERE user_id = ?",
                "SELECT COUNT(*) FROM player_profile_details WHERE user_id = ?",
                "SELECT COUNT(*) FROM player_activity_preferences WHERE user_id = ?",
                "SELECT COUNT(*) FROM availability_posts WHERE user_id = ?",
                "SELECT COUNT(*) FROM official_team_memberships WHERE user_id = ?",
                "SELECT COUNT(*) FROM team_creator_licenses WHERE user_id = ? AND revoked_at IS NULL")) {
            assertThat(count(sql, leaving.id())).as(sql).isZero();
        }
        assertThat(count("SELECT COUNT(*) FROM friendships WHERE low_user_id = ? OR high_user_id = ?",
                leaving.id(), leaving.id())).isZero();
        assertThat(count("SELECT COUNT(*) FROM user_blocks WHERE blocker_user_id = ? OR blocked_user_id = ?",
                leaving.id(), leaving.id())).isZero();
        assertThat(count("SELECT COUNT(*) FROM availability_posts WHERE id = ?", post)).isZero();
        assertThat(jdbcTemplate.queryForObject("SELECT status FROM matches WHERE id = ?", String.class, upcomingMatch))
                .isEqualTo("CANCELLED");
        // The account can no longer be reported, and is not found by search.
        User viewer = api.login(organiser);
        kit.send(post("/v1/reports"), viewer, """
                {"targetType":"USER","targetId":"%s","reasonCode":"SPAM"}
                """.formatted(leaving.id())).andExpect(status().isNotFound());
        send(get("/v1/players/search").param("q", "deleted_"), viewer)
                .andExpect(jsonPath("$[?(@.id == '%s')]".formatted(leaving.id()), hasSize(0)));

        // The team lives on with the teammate as its owner.
        assertThat(jdbcTemplate.queryForObject("SELECT owner_user_id FROM official_teams WHERE id = ?", UUID.class,
                home.id())).isEqualTo(teammate.id());
        assertThat(jdbcTemplate.queryForObject(
                "SELECT role FROM official_team_memberships WHERE team_id = ? AND user_id = ?", String.class,
                home.id(), teammate.id())).isEqualTo("OWNER");

        // History is unchanged, row for row, and still explains every rating.
        assertThat(history(tournament, leaving.id(), home.id())).isEqualTo(historyBefore);
        kit.assertHistoryExplainsRatings(season);
        // Moderation records are kept (the report the person filed is still there).
        assertThat(count("SELECT COUNT(*) FROM moderation_reports WHERE id = ?", reportByLeaving)).isEqualTo(1);

        // Other people still read the tournament and the leaderboard; the person shows up only anonymised.
        JsonNode done = kit.view(tournament, viewer);
        assertThat(done.get("status").asText()).isEqualTo("COMPLETED");
        assertThat(done.get("championTeamId").asText()).isEqualTo(home.id().toString());
        assertThat(done.toString()).doesNotContain(leaving.username());
        JsonNode leaderboard = kit.json(kit.send(get("/v1/ratings/leaderboard")
                .param("activitySlug", ACTIVITY).param("subjectType", "PLAYER"), viewer).andExpect(status().isOk()));
        assertThat(leaderboard.toString()).doesNotContain(leaving.username());

        // Running the job again changes nothing.
        accountDeletionService.processDueDeletions();
        assertThat(history(tournament, leaving.id(), home.id())).isEqualTo(historyBefore);
        assertThat(count("SELECT COUNT(*) FROM account_deletion_requests WHERE user_id = ? AND status = 'COMPLETED'",
                leaving.id())).isEqualTo(1);
    }

    /** The shared records the person took part in, which must survive their deletion unchanged. */
    private Map<String, List<Map<String, Object>>> history(UUID tournament, UUID userId, UUID teamId) {
        return Map.of(
                "tournaments", jdbcTemplate.queryForList("SELECT * FROM tournaments WHERE id = ?", tournament),
                "tournament_teams", jdbcTemplate.queryForList(
                        "SELECT * FROM tournament_teams WHERE tournament_id = ? ORDER BY team_id", tournament),
                "tournament_fixtures", jdbcTemplate.queryForList(
                        "SELECT * FROM tournament_fixtures WHERE tournament_id = ? ORDER BY id", tournament),
                "fixture_results", jdbcTemplate.queryForList("""
                        SELECT * FROM fixture_results
                        WHERE fixture_id IN (SELECT id FROM tournament_fixtures WHERE tournament_id = ?) ORDER BY id
                        """, tournament),
                "rating_changes", jdbcTemplate.queryForList(
                        "SELECT * FROM rating_changes WHERE subject_id IN (?, ?) ORDER BY id", userId, teamId),
                "competitor_ratings", jdbcTemplate.queryForList(
                        "SELECT * FROM competitor_ratings WHERE subject_id IN (?, ?) ORDER BY subject_id, season_id",
                        userId, teamId));
    }

    private void assertNotDeleted(User user) {
        Map<String, Object> account = jdbcTemplate.queryForMap("""
                SELECT u.email, u.deleted_at, p.username FROM users u JOIN player_profiles p ON p.user_id = u.id
                WHERE u.id = ?
                """, user.id());
        assertThat(account.get("DELETED_AT")).isNull();
        assertThat(account.get("EMAIL")).isEqualTo(user.username() + "@example.test");
        assertThat(account.get("USERNAME")).isEqualTo(user.username());
    }

    private static String passwordBody(String password) {
        return "{\"password\":\"" + password + "\"}";
    }

    private ResultActions send(MockHttpServletRequestBuilder request, User user) throws Exception {
        return mockMvc.perform(request.header("Authorization", user.bearer()));
    }

    private ResultActions send(MockHttpServletRequestBuilder request, User user, String body) throws Exception {
        return mockMvc.perform(request.header("Authorization", user.bearer())
                .contentType(MediaType.APPLICATION_JSON)
                .content(body));
    }

    private int count(String sql, Object... arguments) {
        Integer value = jdbcTemplate.queryForObject(sql, Integer.class, arguments);
        return value == null ? 0 : value;
    }
}
