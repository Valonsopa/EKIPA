package app.ekipa.api.moderation;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.notNullValue;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import app.ekipa.api.support.TestApi;
import app.ekipa.api.support.TestApi.User;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/**
 * AC-19: reports of users, posts, matches and teams; review states; moderator actions (warn, mute, suspend, dismiss)
 * with an audit log; appeals; and the rule that only moderators and super admins can act. Subclasses choose the
 * database (H2 or real PostgreSQL).
 */
public abstract class ModerationFlowTests {
    private static final String ACTIVITY = "football";

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private JdbcTemplate jdbcTemplate;

    private TestApi api;

    @BeforeEach
    void setUp() {
        api = new TestApi(mockMvc, objectMapper, jdbcTemplate);
    }

    @Test
    public void usersPostsMatchesAndTeamsCanBeReportedAndReportsNeverSanctionAutomatically() throws Exception {
        User reporter = api.verifiedUser("md_rep");
        User target = api.verifiedUser("md_tgt");
        api.selectActivities(target, ACTIVITY);
        api.grantCreatorLicense(target, ACTIVITY);
        UUID postId = api.createPost(target, ACTIVITY);
        UUID matchId = api.createMatch(target, ACTIVITY, Instant.now().plus(Duration.ofDays(2)));
        UUID teamId = api.createTeam(target, ACTIVITY, "Report FC " + UUID.randomUUID().toString().substring(0, 6));

        for (String[] report : List.of(
                new String[] {"USER", target.id().toString()},
                new String[] {"POST", postId.toString()},
                new String[] {"MATCH", matchId.toString()},
                new String[] {"TEAM", teamId.toString()})) {
            send(post("/v1/reports"), reporter, reportBody(report[0], UUID.fromString(report[1]), "HARASSMENT"))
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.status").value("OPEN"))
                    .andExpect(jsonPath("$.targetType").value(report[0]))
                    .andExpect(jsonPath("$.targetId").value(report[1]))
                    .andExpect(jsonPath("$.reasonCode").value("HARASSMENT"));
        }
        // Every report names the person responsible: the user, the post author, the organiser, the team owner.
        assertThat(count("SELECT COUNT(*) FROM moderation_reports WHERE reporter_user_id = ? AND target_user_id = ?",
                reporter.id(), target.id())).isEqualTo(4);

        // The same open report twice, a report about oneself, unknown targets and bad input are refused.
        send(post("/v1/reports"), reporter, reportBody("USER", target.id(), "SPAM"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("REPORT_ALREADY_OPEN"));
        send(post("/v1/reports"), target, reportBody("POST", postId, "SPAM"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code").value("REPORT_SELF_NOT_ALLOWED"));
        send(post("/v1/reports"), reporter, reportBody("MATCH", UUID.randomUUID(), "SPAM"))
                .andExpect(status().isNotFound());
        send(post("/v1/reports"), reporter, reportBody("USER", target.id(), "NOT_A_REASON"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(post("/v1/reports").contentType(MediaType.APPLICATION_JSON)
                        .content(reportBody("USER", target.id(), "SPAM")))
                .andExpect(status().isUnauthorized());

        // More reports from other people still do not restrict the target: only a moderator decides (AC-19).
        for (int i = 0; i < 3; i++) {
            send(post("/v1/reports"), api.verifiedUser("md_more"), reportBody("USER", target.id(), "SPAM"))
                    .andExpect(status().isCreated());
        }
        assertThat(count("SELECT COUNT(*) FROM user_sanctions WHERE user_id = ?", target.id())).isZero();
        send(get("/v1/me/moderation"), target)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.mutedUntil").value(nullValue()))
                .andExpect(jsonPath("$.suspendedUntil").value(nullValue()))
                .andExpect(jsonPath("$.decisions", hasSize(0)));
        api.createPost(target, ACTIVITY);
        api.createMatch(target, ACTIVITY, Instant.now().plus(Duration.ofDays(3)));

        // The reporter sees their own reports and their state.
        send(get("/v1/me/moderation"), reporter)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.reports", hasSize(4)))
                .andExpect(jsonPath("$.reports[0].status").value("OPEN"));
    }

    @Test
    public void onlyModeratorsAndSuperAdminsCanSeeTheQueueAndAct() throws Exception {
        User reporter = api.verifiedUser("md_rep");
        User target = api.verifiedUser("md_tgt");
        User regular = api.verifiedUser("md_reg");
        User moderator = api.verifiedUser("md_mod");
        User superAdmin = api.verifiedUser("md_sa");
        api.grantRole(moderator, "MODERATOR");
        api.grantRole(superAdmin, "SUPER_ADMIN");
        UUID reportId = report(reporter, "USER", target.id());

        for (User outsider : List.of(regular, reporter, target)) {
            send(get("/v1/moderation/reports"), outsider).andExpect(status().isForbidden());
            send(get("/v1/moderation/reports/{id}", reportId), outsider).andExpect(status().isForbidden());
            send(post("/v1/moderation/reports/{id}/review", reportId), outsider).andExpect(status().isForbidden());
            send(post("/v1/moderation/reports/{id}/actions", reportId), outsider,
                    decisionBody("SUSPEND", "Repeated harassment", 24)).andExpect(status().isForbidden());
            send(get("/v1/moderation/appeals"), outsider).andExpect(status().isForbidden());
            send(post("/v1/moderation/appeals/{id}/decision", UUID.randomUUID()), outsider,
                    "{\"outcome\":\"OVERTURNED\",\"reason\":\"Not my call\"}").andExpect(status().isForbidden());
        }
        mockMvc.perform(get("/v1/moderation/reports")).andExpect(status().isUnauthorized());
        assertThat(count("SELECT COUNT(*) FROM moderation_actions WHERE report_id = ?", reportId)).isZero();
        assertThat(count("SELECT COUNT(*) FROM user_sanctions WHERE user_id = ?", target.id())).isZero();

        // Moderators and super admins see the queue.
        for (User staff : List.of(moderator, superAdmin)) {
            send(get("/v1/moderation/reports"), staff)
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$[?(@.id == '%s')]".formatted(reportId), hasSize(1)));
        }
        // A moderator is not a super admin: the license console stays closed to them.
        send(get("/v1/admin/team-creator-licenses"), moderator).andExpect(status().isForbidden());
        send(get("/v1/admin/team-creator-licenses"), superAdmin).andExpect(status().isOk());

        // Nobody decides a case about themselves.
        User reportedModerator = api.verifiedUser("md_mod2");
        api.grantRole(reportedModerator, "MODERATOR");
        UUID aboutModerator = report(reporter, "USER", reportedModerator.id());
        send(post("/v1/moderation/reports/{id}/actions", aboutModerator), reportedModerator,
                decisionBody("DISMISS", "Nothing to see here", null)).andExpect(status().isForbidden());
    }

    @Test
    public void reviewStatesAndEveryModeratorActionAreAuditedAndEnforced() throws Exception {
        User reporter = api.verifiedUser("md_rep");
        User target = api.verifiedUser("md_tgt");
        User moderator = api.verifiedUser("md_mod");
        api.grantRole(moderator, "MODERATOR");
        api.selectActivities(target, ACTIVITY);

        // OPEN -> UNDER_REVIEW -> ACTIONED with a warning, which restricts nothing.
        UUID warned = report(reporter, "USER", target.id());
        send(post("/v1/moderation/reports/{id}/review", warned), moderator)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("UNDER_REVIEW"))
                .andExpect(jsonPath("$.reviewerUserId").value(moderator.id().toString()));
        send(post("/v1/moderation/reports/{id}/actions", warned), moderator,
                decisionBody("WARN", "  Please keep it friendly  ", null))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.action").value("WARN"))
                .andExpect(jsonPath("$.reason").value("Please keep it friendly"))
                .andExpect(jsonPath("$.actorUserId").value(moderator.id().toString()))
                .andExpect(jsonPath("$.targetUserId").value(target.id().toString()))
                .andExpect(jsonPath("$.occurredAt").value(notNullValue()));
        JsonNode warnedReport = json(send(get("/v1/moderation/reports/{id}", warned), moderator)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ACTIONED"))
                .andExpect(jsonPath("$.resolvedAt").value(notNullValue())));
        // The audit log: who, what, when and why, in order.
        JsonNode history = warnedReport.get("history");
        assertThat(history).hasSize(2);
        assertThat(history.get(0).get("action").asText()).isEqualTo("REVIEW_STARTED");
        assertThat(history.get(1).get("action").asText()).isEqualTo("WARN");
        assertThat(history.get(1).get("actorUsername").asText()).isEqualTo(moderator.username());
        assertThat(history.get(1).get("reason").asText()).isEqualTo("Please keep it friendly");
        api.createPost(target, ACTIVITY);

        // A decided report cannot be decided again; a closed report leaves the default queue.
        send(post("/v1/moderation/reports/{id}/actions", warned), moderator,
                decisionBody("SUSPEND", "Changed my mind", 24))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("REPORT_ALREADY_CLOSED"));
        send(post("/v1/moderation/reports/{id}/review", warned), moderator)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("REPORT_ALREADY_CLOSED"));
        send(get("/v1/moderation/reports"), moderator)
                .andExpect(jsonPath("$[?(@.id == '%s')]".formatted(warned), hasSize(0)));
        send(get("/v1/moderation/reports").param("status", "ACTIONED"), moderator)
                .andExpect(jsonPath("$[?(@.id == '%s')]".formatted(warned), hasSize(1)));

        // DISMISS closes a report straight from OPEN and sanctions nobody.
        UUID dismissed = report(api.verifiedUser("md_rep2"), "USER", target.id());
        send(post("/v1/moderation/reports/{id}/actions", dismissed), moderator,
                decisionBody("DISMISS", "No rule was broken", null))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.action").value("DISMISS"));
        send(get("/v1/moderation/reports/{id}", dismissed), moderator)
                .andExpect(jsonPath("$.status").value("DISMISSED"));
        assertThat(count("SELECT COUNT(*) FROM user_sanctions WHERE user_id = ?", target.id())).isZero();

        // A reason is required; a mute or suspension needs a duration, the other decisions must not have one.
        UUID muted = report(api.verifiedUser("md_rep3"), "USER", target.id());
        send(post("/v1/moderation/reports/{id}/actions", muted), moderator, decisionBody("MUTE", "  ", 24))
                .andExpect(status().isBadRequest());
        send(post("/v1/moderation/reports/{id}/actions", muted), moderator, decisionBody("MUTE", "Spamming posts", null))
                .andExpect(status().isBadRequest());
        send(post("/v1/moderation/reports/{id}/actions", muted), moderator, decisionBody("WARN", "Spamming posts", 5))
                .andExpect(status().isBadRequest());
        send(post("/v1/moderation/reports/{id}/actions", muted), moderator,
                decisionBody("MUTE", "Spamming posts", 9000)).andExpect(status().isBadRequest());

        // MUTE: no publishing, but reading, joining and reporting still work.
        send(post("/v1/moderation/reports/{id}/actions", muted), moderator,
                decisionBody("MUTE", "Spamming posts", 24))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.action").value("MUTE"))
                .andExpect(jsonPath("$.sanctionEndsAt").value(notNullValue()));
        send(post("/v1/availability"), target, postBody())
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("ACCOUNT_MUTED"));
        send(post("/v1/matches"), target, matchBody())
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("ACCOUNT_MUTED"));
        send(get("/v1/me"), target).andExpect(status().isOk());
        send(post("/v1/reports"), target, reportBody("USER", reporter.id(), "OTHER"))
                .andExpect(status().isCreated());
        send(get("/v1/me/moderation"), target)
                .andExpect(jsonPath("$.mutedUntil").value(notNullValue()))
                .andExpect(jsonPath("$.suspendedUntil").value(nullValue()));

        // SUSPEND: no changes at all, except appeals, safety tools, sessions and account deletion.
        UUID suspended = report(api.verifiedUser("md_rep4"), "USER", target.id());
        JsonNode suspension = json(send(post("/v1/moderation/reports/{id}/actions", suspended), moderator,
                decisionBody("SUSPEND", "Threats in chat", 72)).andExpect(status().isOk()));
        send(post("/v1/matches/{id}/join", UUID.randomUUID()), target)
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("ACCOUNT_SUSPENDED"));
        send(post("/v1/friends/requests"), target, "{\"userId\":\"" + reporter.id() + "\"}")
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("ACCOUNT_SUSPENDED"));
        send(get("/v1/me"), target).andExpect(status().isOk());
        send(get("/v1/me/account-deletion"), target).andExpect(status().isOk());
        send(post("/v1/me/moderation/decisions/{id}/appeal", suspension.get("id").asText()), target,
                "{\"message\":\"I was answering a threat, please look again.\"}")
                .andExpect(status().isCreated());

        // A sanction that has run out no longer applies.
        jdbcTemplate.update("UPDATE user_sanctions SET starts_at = ?, ends_at = ? WHERE user_id = ?",
                java.sql.Timestamp.from(Instant.now().minusSeconds(120)),
                java.sql.Timestamp.from(Instant.now().minusSeconds(60)), target.id());
        api.createPost(target, ACTIVITY);
        send(get("/v1/me/moderation"), target)
                .andExpect(jsonPath("$.mutedUntil").value(nullValue()))
                .andExpect(jsonPath("$.suspendedUntil").value(nullValue()))
                .andExpect(jsonPath("$.decisions", hasSize(3)));
    }

    @Test
    public void appealsAreDecidedByAnotherModeratorAndOverturningLiftsTheSanction() throws Exception {
        User reporter = api.verifiedUser("md_rep");
        User target = api.verifiedUser("md_tgt");
        User moderator = api.verifiedUser("md_mod");
        User secondModerator = api.verifiedUser("md_mod2");
        User superAdmin = api.verifiedUser("md_sa");
        api.grantRole(moderator, "MODERATOR");
        api.grantRole(secondModerator, "MODERATOR");
        api.grantRole(superAdmin, "SUPER_ADMIN");
        api.selectActivities(target, ACTIVITY);

        UUID reportId = report(reporter, "USER", target.id());
        UUID suspension = UUID.fromString(json(send(post("/v1/moderation/reports/{id}/actions", reportId),
                moderator, decisionBody("SUSPEND", "Abusive messages", 48)).andExpect(status().isOk()))
                .get("id").asText());
        send(post("/v1/availability"), target, postBody()).andExpect(status().isForbidden());

        // Only the person the decision was about can appeal it, once, with a real message.
        send(post("/v1/me/moderation/decisions/{id}/appeal", suspension), reporter,
                "{\"message\":\"I want to appeal this for them.\"}").andExpect(status().isNotFound());
        send(post("/v1/me/moderation/decisions/{id}/appeal", suspension), target, "{\"message\":\"no\"}")
                .andExpect(status().isBadRequest());
        JsonNode appeal = json(send(post("/v1/me/moderation/decisions/{id}/appeal", suspension), target,
                "{\"message\":\"Those messages were sent by my brother.\"}")
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("OPEN")));
        UUID appealId = UUID.fromString(appeal.get("id").asText());
        send(post("/v1/me/moderation/decisions/{id}/appeal", suspension), target,
                "{\"message\":\"Appealing a second time, again.\"}")
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("APPEAL_ALREADY_FILED"));

        // A dismissal is not a decision against anyone, so it cannot be appealed.
        UUID dismissedReport = report(api.verifiedUser("md_rep2"), "USER", target.id());
        UUID dismissal = UUID.fromString(json(send(post("/v1/moderation/reports/{id}/actions", dismissedReport),
                moderator, decisionBody("DISMISS", "No rule was broken", null))).get("id").asText());
        send(post("/v1/me/moderation/decisions/{id}/appeal", dismissal), target,
                "{\"message\":\"Appealing something that helped me.\"}")
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("APPEAL_NOT_ALLOWED"));

        // The appeal is in the moderators' appeal queue with the original decision.
        send(get("/v1/moderation/appeals"), secondModerator)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.id == '%s' && @.action == 'SUSPEND' && @.actionActorUsername == '%s')]"
                        .formatted(appealId, moderator.username()), hasSize(1)));

        // The moderator who suspended cannot judge the appeal; another moderator can.
        send(post("/v1/moderation/appeals/{id}/decision", appealId), moderator,
                "{\"outcome\":\"UPHELD\",\"reason\":\"I stand by it\"}")
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("APPEAL_REVIEWER_CONFLICT"));
        send(post("/v1/moderation/appeals/{id}/decision", appealId), secondModerator,
                "{\"outcome\":\"OVERTURNED\",\"reason\":\"Account was shared; lifting\"}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("OVERTURNED"))
                .andExpect(jsonPath("$.decidedBy").value(secondModerator.id().toString()));
        send(post("/v1/moderation/appeals/{id}/decision", appealId), superAdmin,
                "{\"outcome\":\"UPHELD\",\"reason\":\"Too late, already decided\"}")
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("APPEAL_ALREADY_DECIDED"));

        // Overturned: the suspension is lifted at once and the person sees the outcome.
        api.createPost(target, ACTIVITY);
        send(get("/v1/me/moderation"), target)
                .andExpect(jsonPath("$.suspendedUntil").value(nullValue()))
                .andExpect(jsonPath("$.decisions[0].action").value("SUSPEND"))
                .andExpect(jsonPath("$.decisions[0].active").value(false))
                .andExpect(jsonPath("$.decisions[0].liftedAt").value(notNullValue()))
                .andExpect(jsonPath("$.decisions[0].appeal.status").value("OVERTURNED"))
                .andExpect(jsonPath("$.decisions[0].appeal.decisionReason").value("Account was shared; lifting"));
        assertThat(count("""
                SELECT COUNT(*) FROM moderation_actions
                WHERE appeal_id = ? AND action = 'APPEAL_OVERTURNED' AND actor_user_id = ?
                """, appealId, secondModerator.id())).isEqualTo(1);

        // A super admin may decide an appeal of their own decision; an upheld appeal keeps the sanction.
        UUID secondReport = report(api.verifiedUser("md_rep3"), "USER", target.id());
        UUID mute = UUID.fromString(json(send(post("/v1/moderation/reports/{id}/actions", secondReport),
                superAdmin, decisionBody("MUTE", "Spam again", 24))).get("id").asText());
        UUID secondAppeal = UUID.fromString(json(send(post("/v1/me/moderation/decisions/{id}/appeal", mute), target,
                "{\"message\":\"I only posted twice, not spam.\"}")).get("id").asText());
        send(post("/v1/moderation/appeals/{id}/decision", secondAppeal), superAdmin,
                "{\"outcome\":\"UPHELD\",\"reason\":\"Five identical posts in an hour\"}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("UPHELD"));
        send(post("/v1/availability"), target, postBody())
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("ACCOUNT_MUTED"));
        send(get("/v1/moderation/appeals").param("status", "UPHELD"), superAdmin)
                .andExpect(jsonPath("$[?(@.id == '%s')]".formatted(secondAppeal), hasSize(1)));
    }

    private UUID report(User reporter, String type, UUID targetId) throws Exception {
        return UUID.fromString(json(send(post("/v1/reports"), reporter, reportBody(type, targetId, "HARASSMENT"))
                .andExpect(status().isCreated())).get("id").asText());
    }

    private static String reportBody(String type, UUID targetId, String reason) {
        return """
                {"targetType":"%s","targetId":"%s","reasonCode":"%s","details":"Rude messages after the game"}
                """.formatted(type, targetId, reason);
    }

    private static String decisionBody(String action, String reason, Integer hours) {
        return """
                {"action":"%s","reason":"%s","durationHours":%s}
                """.formatted(action, reason, hours == null ? "null" : hours.toString());
    }

    private static String postBody() {
        return """
                {"activitySlug":"%s","mode":"PLAYER_LFG","message":"Anyone?","visibility":"PUBLIC","expiresAt":"%s"}
                """.formatted(ACTIVITY, Instant.now().plusSeconds(3600));
    }

    private static String matchBody() {
        Instant start = Instant.now().plus(Duration.ofDays(1));
        return """
                {"activitySlug":"%s","title":"Game","startAt":"%s","endAt":"%s","maxPlayers":4}
                """.formatted(ACTIVITY, start, start.plusSeconds(3600));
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
}
