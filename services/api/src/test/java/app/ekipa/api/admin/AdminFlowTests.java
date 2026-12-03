package app.ekipa.api.admin;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.not;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import app.ekipa.api.support.TestApi;
import app.ekipa.api.support.TestApi.User;
import app.ekipa.api.tournament.CompetitionKit;
import app.ekipa.api.tournament.CompetitionKit.Team;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.function.Supplier;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/**
 * T07: the admin panel API. Staff (moderators and super admins) list, filter and view users, posts, casual matches and
 * tournaments, suspend and restore users, remove posts and cancel matches and tournaments; every write is audited;
 * everyone else gets 401 (signed out) or 403 (signed in). Subclasses choose the database (H2 or real PostgreSQL).
 */
public abstract class AdminFlowTests {
    private static final String ACTIVITY = "football";
    private static final String REASON = "{\"reason\":\"Breaks the community rules\"}";
    private static final String SUSPEND = "{\"reason\":\"Threats in chat\",\"durationHours\":72}";

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private JdbcTemplate jdbcTemplate;

    private TestApi api;
    private CompetitionKit kit;

    @BeforeEach
    void setUp() {
        api = new TestApi(mockMvc, objectMapper, jdbcTemplate);
        kit = new CompetitionKit(mockMvc, objectMapper, jdbcTemplate);
    }

    @Test
    public void everyAdminEndpointIsForStaffOnly() throws Exception {
        User player = api.verifiedUser("ad_player");
        User target = api.verifiedUser("ad_target");
        User moderator = staff("ad_mod", "MODERATOR");
        User superAdmin = staff("ad_super", "SUPER_ADMIN");
        api.selectActivities(target, ACTIVITY);
        UUID postId = api.createPost(target, ACTIVITY);
        UUID matchId = api.createMatch(target, ACTIVITY, Instant.now().plus(Duration.ofDays(2)));
        UUID tournamentId = kit.tournament(target, ACTIVITY, "KNOCKOUT", null, null);

        // Each request is built afresh: a MockMvc request builder keeps every header added to it.
        List<Supplier<MockHttpServletRequestBuilder>> reads = List.of(
                () -> get("/v1/admin/dashboard"),
                () -> get("/v1/admin/users"),
                () -> get("/v1/admin/users?q=ad_target&status=ACTIVE"),
                () -> get("/v1/admin/users/{id}", target.id()),
                () -> get("/v1/admin/content/posts"),
                () -> get("/v1/admin/content/posts?status=OPEN&activity=football"),
                () -> get("/v1/admin/content/posts/{id}", postId),
                () -> get("/v1/admin/matches"),
                () -> get("/v1/admin/matches?status=OPEN"),
                () -> get("/v1/admin/matches/{id}", matchId),
                () -> get("/v1/admin/tournaments"),
                () -> get("/v1/admin/tournaments?status=REGISTRATION"),
                () -> get("/v1/admin/tournaments/{id}", tournamentId));
        for (Supplier<MockHttpServletRequestBuilder> read : reads) {
            mockMvc.perform(read.get()).andExpect(status().isUnauthorized());
            send(read.get(), player).andExpect(status().isForbidden());
            send(read.get(), moderator).andExpect(status().isOk());
            send(read.get(), superAdmin).andExpect(status().isOk());
        }

        List<String[]> writes = List.of(
                new String[] {"/v1/admin/users/" + target.id() + "/suspend", SUSPEND},
                new String[] {"/v1/admin/users/" + target.id() + "/restore", REASON},
                new String[] {"/v1/admin/content/posts/" + postId + "/remove", REASON},
                new String[] {"/v1/admin/matches/" + matchId + "/cancel", REASON},
                new String[] {"/v1/admin/tournaments/" + tournamentId + "/cancel", REASON});
        for (String[] write : writes) {
            mockMvc.perform(post(write[0]).contentType(MediaType.APPLICATION_JSON).content(write[1]))
                    .andExpect(status().isUnauthorized());
            send(post(write[0]), player, write[1]).andExpect(status().isForbidden());
        }
        // The refused writes changed nothing and wrote nothing to either audit log.
        assertThat(count("SELECT COUNT(*) FROM user_sanctions WHERE user_id = ?", target.id())).isZero();
        assertThat(count("SELECT COUNT(*) FROM moderation_actions WHERE target_user_id = ?", target.id())).isZero();
        assertThat(count("SELECT COUNT(*) FROM admin_actions WHERE target_user_id = ?", target.id())).isZero();
        assertThat(text("SELECT status FROM availability_posts WHERE id = ?", postId)).isEqualTo("OPEN");
        assertThat(text("SELECT status FROM matches WHERE id = ?", matchId)).isEqualTo("OPEN");
        assertThat(count("SELECT COUNT(*) FROM tournaments WHERE id = ? AND cancelled_at IS NULL", tournamentId))
                .isEqualTo(1);
    }

    @Test
    public void usersCanBeFoundSuspendedAndRestoredWithAnAuditTrail() throws Exception {
        User moderator = staff("ad_mod", "MODERATOR");
        User superAdmin = staff("ad_super", "SUPER_ADMIN");
        User otherModerator = staff("ad_mod2", "MODERATOR");
        User target = api.verifiedUser("ad_find");
        api.selectActivities(target, ACTIVITY);

        // Find by username; moderators do not see email addresses, super admins do (and can search by them).
        send(get("/v1/admin/users").param("q", target.username().toUpperCase()), moderator)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].id").value(target.id().toString()))
                .andExpect(jsonPath("$[0].status").value("ACTIVE"))
                .andExpect(jsonPath("$[0].email").value(nullValue()))
                .andExpect(jsonPath("$[0].roles", hasSize(0)));
        send(get("/v1/admin/users").param("q", target.username() + "@example.test"), superAdmin)
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].email").value(target.username() + "@example.test"));
        send(get("/v1/admin/users").param("q", target.id().toString()), moderator)
                .andExpect(jsonPath("$[0].id").value(target.id().toString()));
        send(get("/v1/admin/users").param("q", "%"), moderator).andExpect(status().isOk());
        send(get("/v1/admin/users").param("role", "MODERATOR").param("limit", "100"), moderator)
                .andExpect(jsonPath("$[*].id", hasItem(otherModerator.id().toString())))
                .andExpect(jsonPath("$[*].id", not(hasItem(target.id().toString()))));
        send(get("/v1/admin/users").param("status", "NOT_A_STATUS"), moderator).andExpect(status().isBadRequest());
        send(get("/v1/admin/users/{id}", UUID.randomUUID()), moderator).andExpect(status().isNotFound());
        send(get("/v1/admin/users/{id}", target.id()), moderator)
                .andExpect(jsonPath("$.user.username").value(target.username()))
                .andExpect(jsonPath("$.activities[0]").value(ACTIVITY))
                .andExpect(jsonPath("$.history", hasSize(0)));

        // Suspend: needs a reason and a duration.
        send(post("/v1/admin/users/{id}/suspend", target.id()), moderator, "{\"reason\":\"Threats in chat\"}")
                .andExpect(status().isBadRequest());
        send(post("/v1/admin/users/{id}/suspend", target.id()), moderator,
                "{\"reason\":\"   \",\"durationHours\":24}")
                .andExpect(status().isBadRequest());
        send(post("/v1/admin/users/{id}/suspend", target.id()), moderator, SUSPEND)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.user.status").value("SUSPENDED"))
                .andExpect(jsonPath("$.user.suspendedUntil").isNotEmpty())
                .andExpect(jsonPath("$.history[0].source").value("MODERATION"))
                .andExpect(jsonPath("$.history[0].action").value("SUSPEND"))
                .andExpect(jsonPath("$.history[0].actorUsername").value(moderator.username()))
                .andExpect(jsonPath("$.history[0].reason").value("Threats in chat"));
        // It is the T06 suspension: written to the moderation audit log without a report, enforced, appealable.
        assertThat(count("""
                SELECT COUNT(*) FROM moderation_actions
                WHERE target_user_id = ? AND actor_user_id = ? AND action = 'SUSPEND' AND report_id IS NULL
                """, target.id(), moderator.id())).isEqualTo(1);
        send(post("/v1/matches"), target, matchBody())
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("ACCOUNT_SUSPENDED"));
        send(get("/v1/me/moderation"), target)
                .andExpect(jsonPath("$.suspendedUntil").isNotEmpty())
                .andExpect(jsonPath("$.decisions[0].action").value("SUSPEND"));
        send(get("/v1/admin/users").param("status", "SUSPENDED").param("q", target.username()), moderator)
                .andExpect(jsonPath("$", hasSize(1)));
        send(post("/v1/admin/users/{id}/suspend", target.id()), moderator, SUSPEND)
                .andExpect(status().isConflict());

        // Nobody acts on their own account; only a super admin acts on another staff account.
        send(post("/v1/admin/users/{id}/suspend", moderator.id()), moderator, SUSPEND)
                .andExpect(status().isForbidden());
        send(post("/v1/admin/users/{id}/suspend", otherModerator.id()), moderator, SUSPEND)
                .andExpect(status().isForbidden());
        send(post("/v1/admin/users/{id}/suspend", otherModerator.id()), superAdmin, SUSPEND)
                .andExpect(status().isOk());
        send(post("/v1/admin/users/{id}/restore", otherModerator.id()), superAdmin, REASON)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.user.status").value("ACTIVE"));
        send(post("/v1/admin/users/{id}/suspend", UUID.randomUUID()), moderator, SUSPEND)
                .andExpect(status().isNotFound());

        // Restore lifts the suspension (and any mute) and is audited in the admin log.
        send(post("/v1/admin/users/{id}/restore", target.id()), moderator, REASON)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.user.status").value("ACTIVE"))
                .andExpect(jsonPath("$.user.suspendedUntil").value(nullValue()))
                .andExpect(jsonPath("$.history[0].source").value("ADMIN"))
                .andExpect(jsonPath("$.history[0].action").value("USER_RESTORED"))
                .andExpect(jsonPath("$.history[0].reason").value("Breaks the community rules"))
                .andExpect(jsonPath("$.history[1].action").value("SUSPEND"));
        assertThat(count("""
                SELECT COUNT(*) FROM admin_actions
                WHERE action = 'USER_RESTORED' AND subject_type = 'USER' AND subject_id = ? AND actor_user_id = ?
                """, target.id(), moderator.id())).isEqualTo(1);
        assertThat(count("SELECT COUNT(*) FROM user_sanctions WHERE user_id = ? AND lifted_at IS NOT NULL",
                target.id())).isEqualTo(1);
        api.createPost(target, ACTIVITY);
        send(post("/v1/admin/users/{id}/restore", target.id()), moderator, REASON)
                .andExpect(status().isConflict());
    }

    @Test
    public void postsCanBeFilteredViewedAndRemoved() throws Exception {
        User moderator = staff("ad_mod", "MODERATOR");
        User author = api.verifiedUser("ad_author");
        api.selectActivities(author, ACTIVITY);
        UUID postId = api.createPost(author, ACTIVITY);

        send(get("/v1/admin/content/posts").param("q", author.username()), moderator)
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].id").value(postId.toString()))
                .andExpect(jsonPath("$[0].status").value("OPEN"))
                .andExpect(jsonPath("$[0].authorUsername").value(author.username()));
        send(get("/v1/admin/content/posts").param("q", author.username()).param("activity", "tennis"), moderator)
                .andExpect(jsonPath("$", hasSize(0)));
        send(get("/v1/admin/content/posts").param("q", author.username()).param("status", "REMOVED"), moderator)
                .andExpect(jsonPath("$", hasSize(0)));

        send(post("/v1/admin/content/posts/{id}/remove", postId), moderator, "{\"reason\":\"bad\"}")
                .andExpect(status().isBadRequest());
        send(post("/v1/admin/content/posts/{id}/remove", postId), moderator, REASON)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.post.status").value("REMOVED"))
                .andExpect(jsonPath("$.post.removedAt").isNotEmpty())
                .andExpect(jsonPath("$.history[0].action").value("POST_REMOVED"))
                .andExpect(jsonPath("$.history[0].targetUserId").value(author.id().toString()));
        assertThat(text("SELECT status FROM availability_posts WHERE id = ?", postId)).isEqualTo("CLOSED");
        send(get("/v1/admin/content/posts").param("q", author.username()).param("status", "REMOVED"), moderator)
                .andExpect(jsonPath("$", hasSize(1)));
        // The author cannot reopen a removed post, and it cannot be removed twice.
        send(patch("/v1/availability/{id}", postId), author, "{\"status\":\"OPEN\"}")
                .andExpect(status().isConflict());
        send(post("/v1/admin/content/posts/{id}/remove", postId), moderator, REASON)
                .andExpect(status().isConflict());
        send(post("/v1/admin/content/posts/{id}/remove", UUID.randomUUID()), moderator, REASON)
                .andExpect(status().isNotFound());
    }

    @Test
    public void matchesCanBeFilteredViewedAndCancelled() throws Exception {
        User moderator = staff("ad_mod", "MODERATOR");
        User owner = api.verifiedUser("ad_owner");
        api.selectActivities(owner, ACTIVITY);
        UUID matchId = api.createMatch(owner, ACTIVITY, Instant.now().plus(Duration.ofDays(3)));
        UUID endedId = api.createMatch(owner, ACTIVITY, Instant.now().plus(Duration.ofDays(4)));
        jdbcTemplate.update("UPDATE matches SET start_at = ?, end_at = ? WHERE id = ?",
                Timestamp.from(Instant.now().minus(Duration.ofHours(3))),
                Timestamp.from(Instant.now().minus(Duration.ofHours(1))), endedId);

        send(get("/v1/admin/matches").param("q", owner.username()).param("status", "OPEN"), moderator)
                .andExpect(jsonPath("$", hasSize(2)));
        send(get("/v1/admin/matches/{id}", matchId), moderator)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.match.ownerUsername").value(owner.username()))
                .andExpect(jsonPath("$.match.status").value("OPEN"))
                .andExpect(jsonPath("$.participants").isArray());

        send(post("/v1/admin/matches/{id}/cancel", matchId), moderator, REASON)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.match.status").value("CANCELLED"))
                .andExpect(jsonPath("$.history[0].action").value("MATCH_CANCELLED"))
                .andExpect(jsonPath("$.history[0].actorUsername").value(moderator.username()));
        send(get("/v1/matches/{id}", matchId), owner).andExpect(jsonPath("$.status").value("CANCELLED"));
        send(get("/v1/admin/matches").param("q", owner.username()).param("status", "CANCELLED"), moderator)
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].id").value(matchId.toString()));
        send(post("/v1/admin/matches/{id}/cancel", matchId), moderator, REASON).andExpect(status().isConflict());
        // An ended match keeps its result: it cannot be cancelled.
        send(post("/v1/admin/matches/{id}/cancel", endedId), moderator, REASON).andExpect(status().isConflict());
        assertThat(count("""
                SELECT COUNT(*) FROM admin_actions
                WHERE action = 'MATCH_CANCELLED' AND subject_id = ? AND target_user_id = ? AND actor_user_id = ?
                """, matchId, owner.id(), moderator.id())).isEqualTo(1);
    }

    @Test
    public void aCancelledTournamentCannotChangeAnyMore() throws Exception {
        User moderator = staff("ad_mod", "MODERATOR");
        User organiser = kit.user("ad_org");
        Team home = kit.team(ACTIVITY, "ad_home", 0);
        Team away = kit.team(ACTIVITY, "ad_away", 0);
        Team late = kit.team(ACTIVITY, "ad_late", 0);
        UUID running = kit.tournament(organiser, ACTIVITY, "KNOCKOUT", null, null);
        kit.registerAll(running, List.of(home, away));
        kit.start(running, organiser).andExpect(status().isOk());
        UUID finalId = CompetitionKit.id(kit.knockout(kit.view(running, organiser), 1, 1));
        UUID open = kit.tournament(organiser, ACTIVITY, "KNOCKOUT", null, null);

        send(get("/v1/admin/tournaments").param("q", "Cup").param("status", "KNOCKOUT").param("limit", "100"),
                moderator)
                .andExpect(jsonPath("$[*].id", hasItem(running.toString())));
        send(get("/v1/admin/tournaments/{id}", running), moderator)
                .andExpect(jsonPath("$.tournament.status").value("KNOCKOUT"))
                .andExpect(jsonPath("$.teams", hasSize(2)))
                .andExpect(jsonPath("$.fixtureCount").value(1));

        send(post("/v1/admin/tournaments/{id}/cancel", running), moderator, REASON)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.tournament.status").value("CANCELLED"))
                .andExpect(jsonPath("$.cancelReason").value("Breaks the community rules"))
                .andExpect(jsonPath("$.history[0].action").value("TOURNAMENT_CANCELLED"));
        assertThat(kit.view(running, organiser).get("status").asText()).isEqualTo("CANCELLED");
        kit.submit(running, finalId, organiser, 2, 1)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("TOURNAMENT_CANCELLED"));
        assertThat(count("SELECT COUNT(*) FROM fixture_results WHERE fixture_id = ?", finalId)).isZero();
        send(post("/v1/admin/tournaments/{id}/cancel", running), moderator, REASON).andExpect(status().isConflict());

        send(post("/v1/admin/tournaments/{id}/cancel", open), moderator, REASON).andExpect(status().isOk());
        kit.register(open, late.owner(), late.id())
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("TOURNAMENT_CANCELLED"));
        send(get("/v1/admin/tournaments").param("status", "CANCELLED").param("limit", "100"), moderator)
                .andExpect(jsonPath("$[*].id", hasItem(open.toString())))
                .andExpect(jsonPath("$[*].id", hasItem(running.toString())));

        // A completed tournament cannot be cancelled.
        UUID finished = kit.tournament(organiser, ACTIVITY, "KNOCKOUT", null, null);
        Team first = kit.team(ACTIVITY, "ad_one", 0);
        Team second = kit.team(ACTIVITY, "ad_two", 0);
        kit.registerAll(finished, List.of(first, second));
        kit.start(finished, organiser).andExpect(status().isOk());
        kit.play(finished, CompetitionKit.id(kit.knockout(kit.view(finished, organiser), 1, 1)), organiser, 3, 0);
        assertThat(kit.view(finished, organiser).get("status").asText()).isEqualTo("COMPLETED");
        send(post("/v1/admin/tournaments/{id}/cancel", finished), moderator, REASON).andExpect(status().isConflict());
    }

    @Test
    public void theDashboardCountsWhatNeedsAttention() throws Exception {
        User moderator = staff("ad_mod", "MODERATOR");
        User target = api.verifiedUser("ad_dash");
        JsonNode before = json(send(get("/v1/admin/dashboard"), moderator).andExpect(status().isOk()));
        send(post("/v1/admin/users/{id}/suspend", target.id()), moderator, SUSPEND).andExpect(status().isOk());
        JsonNode after = json(send(get("/v1/admin/dashboard"), moderator).andExpect(status().isOk()));

        assertThat(after.get("usersSuspended").asLong()).isEqualTo(before.get("usersSuspended").asLong() + 1);
        assertThat(after.get("usersTotal").asLong()).isGreaterThanOrEqualTo(2);
        assertThat(after.get("usersNewLast7Days").asLong()).isGreaterThanOrEqualTo(2);
        List<String> fields = new ArrayList<>();
        after.fieldNames().forEachRemaining(fields::add);
        assertThat(fields).contains("openReports", "openAppeals", "openPosts", "upcomingMatches",
                "activeTournaments", "openDisputes", "pendingAccountDeletions", "usersMuted", "generatedAt");
    }

    private User staff(String prefix, String role) throws Exception {
        User user = api.verifiedUser(prefix);
        api.grantRole(user, role);
        return user;
    }

    private String matchBody() {
        Instant start = Instant.now().plus(Duration.ofDays(1));
        return """
                {"activitySlug":"%s","title":"Casual game","description":"Looking for players",
                 "startAt":"%s","endAt":"%s","maxPlayers":4}
                """.formatted(ACTIVITY, start, start.plusSeconds(5400));
    }

    private ResultActions send(MockHttpServletRequestBuilder request, User user) throws Exception {
        return mockMvc.perform(request.header("Authorization", user.bearer()));
    }

    private ResultActions send(MockHttpServletRequestBuilder request, User user, String body) throws Exception {
        return mockMvc.perform(request.header("Authorization", user.bearer())
                .contentType(MediaType.APPLICATION_JSON)
                .content(body));
    }

    private JsonNode json(ResultActions result) throws Exception {
        return objectMapper.readTree(result.andReturn().getResponse().getContentAsString());
    }

    private int count(String sql, Object... arguments) {
        Integer value = jdbcTemplate.queryForObject(sql, Integer.class, arguments);
        return value == null ? 0 : value;
    }

    private String text(String sql, Object... arguments) {
        return jdbcTemplate.queryForObject(sql, String.class, arguments);
    }
}
