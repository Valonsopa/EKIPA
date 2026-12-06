package app.ekipa.api.moderation;

import app.ekipa.api.error.ApiException;
import app.ekipa.api.error.ErrorCode;
import app.ekipa.api.messaging.MessagingService;
import app.ekipa.api.moderation.ModerationModels.ActionResponse;
import app.ekipa.api.moderation.ModerationModels.ActionType;
import app.ekipa.api.moderation.ModerationModels.AppealCreateRequest;
import app.ekipa.api.moderation.ModerationModels.AppealDecisionRequest;
import app.ekipa.api.moderation.ModerationModels.AppealOutcome;
import app.ekipa.api.moderation.ModerationModels.AppealResponse;
import app.ekipa.api.moderation.ModerationModels.AppealStatus;
import app.ekipa.api.moderation.ModerationModels.Decision;
import app.ekipa.api.moderation.ModerationModels.DecisionRequest;
import app.ekipa.api.moderation.ModerationModels.MyAppealResponse;
import app.ekipa.api.moderation.ModerationModels.MyDecisionResponse;
import app.ekipa.api.moderation.ModerationModels.MyModerationResponse;
import app.ekipa.api.moderation.ModerationModels.QueueReportResponse;
import app.ekipa.api.moderation.ModerationModels.ReportCreateRequest;
import app.ekipa.api.moderation.ModerationModels.ReportReason;
import app.ekipa.api.moderation.ModerationModels.ReportResponse;
import app.ekipa.api.moderation.ModerationModels.ReportStatus;
import app.ekipa.api.moderation.ModerationModels.ReportTargetType;
import app.ekipa.api.profile.UserRateLimitService;
import app.ekipa.api.security.AdminAuthorizationService;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Reports, moderator decisions and appeals (AC-19).
 *
 * <p>Rules: a report only queues a case for review and never restricts anyone by itself; only moderators and super
 * admins can review and decide (checked here, on the server); every moderator step is written to the audit log
 * ({@code moderation_actions}); the person a warning, mute or suspension was taken against can appeal it once, and
 * the moderator who took the decision cannot decide that appeal (a super admin can).
 */
@Service
public class ModerationService {
    /** PROPOSED: at most 10 reports per user per hour. */
    static final int REPORTS_PER_HOUR = 10;

    private final JdbcTemplate jdbcTemplate;
    private final Clock clock;
    private final AdminAuthorizationService authorization;
    private final UserRateLimitService rateLimits;
    private final SanctionService sanctions;
    private final MessagingService messaging;

    public ModerationService(
            JdbcTemplate jdbcTemplate,
            Clock clock,
            AdminAuthorizationService authorization,
            UserRateLimitService rateLimits,
            SanctionService sanctions,
            MessagingService messaging) {
        this.jdbcTemplate = jdbcTemplate;
        this.clock = clock;
        this.authorization = authorization;
        this.rateLimits = rateLimits;
        this.sanctions = sanctions;
        this.messaging = messaging;
    }

    // ---- Reporting (any signed-in user) ----

    @Transactional
    public ReportResponse report(UUID reporterId, ReportCreateRequest request) {
        // Also locks the reporter's row, so two identical reports cannot slip past the duplicate check together.
        rateLimits.consume(reporterId, "moderation.report", REPORTS_PER_HOUR, Duration.ofHours(1));
        String evidence = null;
        UUID targetUserId;
        if (request.targetType() == ReportTargetType.MESSAGE) {
            ReportedMessage message = reportableMessage(reporterId, request.targetId());
            targetUserId = message.senderId();
            evidence = message.body();
        } else {
            targetUserId = responsibleUser(request.targetType(), request.targetId());
        }
        if (targetUserId.equals(reporterId)) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, ErrorCode.REPORT_SELF_NOT_ALLOWED);
        }
        Integer open = jdbcTemplate.queryForObject("""
                SELECT COUNT(*) FROM moderation_reports
                WHERE reporter_user_id = ? AND target_type = ? AND target_id = ?
                  AND status IN ('OPEN', 'UNDER_REVIEW')
                """, Integer.class, reporterId, request.targetType().name(), request.targetId());
        if (open != null && open > 0) {
            throw new ApiException(HttpStatus.CONFLICT, ErrorCode.REPORT_ALREADY_OPEN);
        }
        UUID id = UUID.randomUUID();
        Timestamp now = Timestamp.from(clock.instant());
        String details = request.details() == null || request.details().isBlank() ? null : request.details().trim();
        jdbcTemplate.update("""
                INSERT INTO moderation_reports
                    (id, reporter_user_id, target_type, target_id, target_user_id, reason_code, details, evidence,
                     status, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'OPEN', ?, ?)
                """, id, reporterId, request.targetType().name(), request.targetId(), targetUserId,
                request.reasonCode().name(), details, evidence, now, now);
        return findOwnReport(id);
    }

    private record ReportedMessage(UUID senderId, String body) {
    }

    /**
     * A message can be reported only by someone who could read it: a current member of its conversation, or the
     * other person of a direct conversation (who may have blocked the sender, which closes the conversation).
     * Anything else answers 404, like an unknown id, so message ids cannot be probed.
     */
    private ReportedMessage reportableMessage(UUID reporterId, UUID messageId) {
        record Row(UUID senderId, String body, UUID conversationId, UUID low, UUID high) {
        }
        Row row = jdbcTemplate.query("""
                SELECT m.sender_id, m.body, m.conversation_id, c.direct_low, c.direct_high
                FROM messages m JOIN conversations c ON c.id = m.conversation_id
                WHERE m.id = ?
                """, (rs, i) -> new Row(rs.getObject("sender_id", UUID.class), rs.getString("body"),
                        rs.getObject("conversation_id", UUID.class), rs.getObject("direct_low", UUID.class),
                        rs.getObject("direct_high", UUID.class)), messageId)
                .stream().findFirst()
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, ErrorCode.NOT_FOUND, "Report target not found"));
        boolean directPartner = reporterId.equals(row.low()) || reporterId.equals(row.high());
        if (!directPartner && !messaging.canAccess(reporterId, row.conversationId())) {
            throw new ApiException(HttpStatus.NOT_FOUND, ErrorCode.NOT_FOUND, "Report target not found");
        }
        return new ReportedMessage(row.senderId(), row.body());
    }

    /** The person a report is about. Unknown targets (and deleted accounts) answer 404. */
    private UUID responsibleUser(ReportTargetType type, UUID targetId) {
        String sql = switch (type) {
            case USER -> "SELECT id FROM users WHERE id = ? AND deleted_at IS NULL";
            case POST -> "SELECT user_id FROM availability_posts WHERE id = ?";
            case MATCH -> "SELECT owner_id FROM matches WHERE id = ?";
            case TEAM -> "SELECT owner_user_id FROM official_teams WHERE id = ?";
            case MESSAGE -> "SELECT sender_id FROM messages WHERE id = ?";
            case STORY -> "SELECT user_id FROM stories WHERE id = ?";
        };
        return jdbcTemplate.queryForList(sql, UUID.class, targetId).stream().findFirst()
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, ErrorCode.NOT_FOUND, "Report target not found"));
    }

    // ---- The person's own view: their reports, the decisions about them, and appeals ----

    @Transactional(readOnly = true)
    public MyModerationResponse mine(UUID userId) {
        SanctionService.Restrictions restrictions = sanctions.current(userId);
        Instant now = clock.instant();
        List<MyDecisionResponse> decisions = jdbcTemplate.query("""
                SELECT a.id, a.action, a.reason, a.occurred_at, a.sanction_ends_at,
                       s.lifted_at, s.ends_at AS sanction_until,
                       ap.id AS appeal_id, ap.message, ap.status AS appeal_status, ap.created_at AS appeal_created_at,
                       ap.decided_at, ap.decision_reason
                FROM moderation_actions a
                LEFT JOIN user_sanctions s ON s.action_id = a.id
                LEFT JOIN moderation_appeals ap ON ap.action_id = a.id
                WHERE a.target_user_id = ? AND a.action IN ('WARN', 'MUTE', 'SUSPEND')
                ORDER BY a.occurred_at DESC, a.event_seq DESC
                LIMIT 100
                """, (rs, row) -> {
            Instant liftedAt = instant(rs, "lifted_at");
            Instant until = instant(rs, "sanction_until");
            UUID appealId = rs.getObject("appeal_id", UUID.class);
            MyAppealResponse appeal = appealId == null ? null : new MyAppealResponse(
                    appealId,
                    rs.getString("message"),
                    AppealStatus.valueOf(rs.getString("appeal_status")),
                    instant(rs, "appeal_created_at"),
                    instant(rs, "decided_at"),
                    rs.getString("decision_reason"));
            return new MyDecisionResponse(
                    rs.getObject("id", UUID.class),
                    ActionType.valueOf(rs.getString("action")),
                    rs.getString("reason"),
                    instant(rs, "occurred_at"),
                    instant(rs, "sanction_ends_at"),
                    until != null && liftedAt == null && until.isAfter(now),
                    liftedAt,
                    appeal);
        }, userId);
        List<ReportResponse> reports = jdbcTemplate.query("""
                SELECT * FROM moderation_reports WHERE reporter_user_id = ?
                ORDER BY created_at DESC, id LIMIT 100
                """, ModerationService::mapOwnReport, userId);
        return new MyModerationResponse(restrictions.mutedUntil(), restrictions.suspendedUntil(), decisions, reports);
    }

    @Transactional
    public MyAppealResponse appeal(UUID userId, UUID actionId, AppealCreateRequest request) {
        String message = request.message().trim();
        if (message.length() < 10) {
            throw new ApiException(HttpStatus.BAD_REQUEST, ErrorCode.BAD_REQUEST, "Appeal message is too short");
        }
        List<String[]> found = jdbcTemplate.query("""
                SELECT action, target_user_id FROM moderation_actions WHERE id = ? FOR UPDATE
                """, (rs, row) -> new String[] {rs.getString("action"), rs.getString("target_user_id")}, actionId);
        // Someone else's decision looks the same as a missing one.
        if (found.isEmpty() || !found.get(0)[1].equals(userId.toString())) {
            throw new ApiException(HttpStatus.NOT_FOUND, ErrorCode.NOT_FOUND, "Decision not found");
        }
        ActionType action = ActionType.valueOf(found.get(0)[0]);
        if (action != ActionType.WARN && action != ActionType.MUTE && action != ActionType.SUSPEND) {
            throw new ApiException(HttpStatus.CONFLICT, ErrorCode.APPEAL_NOT_ALLOWED);
        }
        Integer existing = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM moderation_appeals WHERE action_id = ?", Integer.class, actionId);
        if (existing != null && existing > 0) {
            throw new ApiException(HttpStatus.CONFLICT, ErrorCode.APPEAL_ALREADY_FILED);
        }
        UUID id = UUID.randomUUID();
        Instant now = clock.instant();
        jdbcTemplate.update("""
                INSERT INTO moderation_appeals (id, action_id, appellant_user_id, message, status, created_at)
                VALUES (?, ?, ?, ?, 'OPEN', ?)
                """, id, actionId, userId, message, Timestamp.from(now));
        return new MyAppealResponse(id, message, AppealStatus.OPEN, now, null, null);
    }

    // ---- Moderators and super admins ----

    /** The queue: open and under-review reports by default (oldest first), or every report in one state. */
    @Transactional(readOnly = true)
    public List<QueueReportResponse> queue(UUID actorId, ReportStatus status) {
        authorization.requireModerator(actorId);
        String filter = status == null ? "r.status IN ('OPEN', 'UNDER_REVIEW')" : "r.status = ?";
        Object[] arguments = status == null ? new Object[0] : new Object[] {status.name()};
        return jdbcTemplate.query(QUEUE_SELECT + " WHERE " + filter + """
                 ORDER BY r.created_at, r.id LIMIT 200
                """, (rs, row) -> mapQueueReport(rs, List.of()), arguments);
    }

    @Transactional(readOnly = true)
    public QueueReportResponse queueReport(UUID actorId, UUID reportId) {
        authorization.requireModerator(actorId);
        return findQueueReport(reportId);
    }

    @Transactional
    public QueueReportResponse startReview(UUID actorId, UUID reportId) {
        authorization.requireModerator(actorId);
        LockedReport report = lockOpenReport(reportId);
        requireNotAboutSelf(actorId, report.targetUserId());
        Instant now = clock.instant();
        jdbcTemplate.update("""
                UPDATE moderation_reports SET status = 'UNDER_REVIEW', reviewer_user_id = ?, updated_at = ?
                WHERE id = ?
                """, actorId, Timestamp.from(now), reportId);
        insertAction(reportId, null, actorId, report.targetUserId(), ActionType.REVIEW_STARTED,
                "Review started", null, now);
        return findQueueReport(reportId);
    }

    @Transactional
    public ActionResponse decide(UUID actorId, UUID reportId, DecisionRequest request) {
        authorization.requireModerator(actorId);
        String reason = normalizeReason(request.reason());
        Decision decision = request.action();
        boolean sanction = decision == Decision.MUTE || decision == Decision.SUSPEND;
        if (sanction && request.durationHours() == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, ErrorCode.BAD_REQUEST, "A mute or suspension needs a duration");
        }
        if (!sanction && request.durationHours() != null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, ErrorCode.BAD_REQUEST, "Only a mute or suspension has a duration");
        }
        LockedReport report = lockOpenReport(reportId);
        requireNotAboutSelf(actorId, report.targetUserId());
        Instant now = clock.instant();
        Instant endsAt = sanction ? now.plus(Duration.ofHours(request.durationHours())) : null;
        UUID actionId = insertAction(reportId, null, actorId, report.targetUserId(),
                ActionType.valueOf(decision.name()), reason, endsAt, now);
        if (sanction) {
            jdbcTemplate.update("""
                    INSERT INTO user_sanctions (id, user_id, action_id, sanction_type, starts_at, ends_at)
                    VALUES (?, ?, ?, ?, ?, ?)
                    """, UUID.randomUUID(), report.targetUserId(), actionId, decision.name(),
                    Timestamp.from(now), Timestamp.from(endsAt));
        }
        jdbcTemplate.update("""
                UPDATE moderation_reports
                SET status = ?, reviewer_user_id = ?, updated_at = ?, resolved_at = ?
                WHERE id = ?
                """, decision == Decision.DISMISS ? "DISMISSED" : "ACTIONED", actorId,
                Timestamp.from(now), Timestamp.from(now), reportId);
        return findAction(actionId);
    }

    @Transactional(readOnly = true)
    public List<AppealResponse> appeals(UUID actorId, AppealStatus status) {
        authorization.requireModerator(actorId);
        AppealStatus wanted = status == null ? AppealStatus.OPEN : status;
        return jdbcTemplate.query(APPEAL_SELECT + """
                 WHERE ap.status = ? ORDER BY ap.created_at, ap.id LIMIT 200
                """, ModerationService::mapAppeal, wanted.name());
    }

    @Transactional
    public AppealResponse decideAppeal(UUID actorId, UUID appealId, AppealDecisionRequest request) {
        authorization.requireModerator(actorId);
        String reason = normalizeReason(request.reason());
        List<Object[]> found = jdbcTemplate.query("""
                SELECT ap.status, ap.action_id, ap.appellant_user_id, a.actor_user_id, a.report_id
                FROM moderation_appeals ap JOIN moderation_actions a ON a.id = ap.action_id
                WHERE ap.id = ?
                """, (rs, row) -> new Object[] {
                rs.getString("status"),
                rs.getObject("action_id", UUID.class),
                rs.getObject("appellant_user_id", UUID.class),
                rs.getObject("actor_user_id", UUID.class),
                rs.getObject("report_id", UUID.class)}, appealId);
        if (found.isEmpty()) {
            throw new ApiException(HttpStatus.NOT_FOUND, ErrorCode.NOT_FOUND, "Appeal not found");
        }
        // Lock the appeal row so two moderators cannot decide it at the same time.
        jdbcTemplate.queryForObject("SELECT id FROM moderation_appeals WHERE id = ? FOR UPDATE", UUID.class, appealId);
        String currentStatus = jdbcTemplate.queryForObject(
                "SELECT status FROM moderation_appeals WHERE id = ?", String.class, appealId);
        if (!AppealStatus.OPEN.name().equals(currentStatus)) {
            throw new ApiException(HttpStatus.CONFLICT, ErrorCode.APPEAL_ALREADY_DECIDED);
        }
        UUID actionId = (UUID) found.get(0)[1];
        UUID appellantId = (UUID) found.get(0)[2];
        UUID originalActor = (UUID) found.get(0)[3];
        UUID reportId = (UUID) found.get(0)[4];
        requireNotAboutSelf(actorId, appellantId);
        if (actorId.equals(originalActor) && !authorization.isSuperAdmin(actorId)) {
            throw new ApiException(HttpStatus.FORBIDDEN, ErrorCode.APPEAL_REVIEWER_CONFLICT);
        }
        Instant now = clock.instant();
        boolean overturned = request.outcome() == AppealOutcome.OVERTURNED;
        UUID decisionId = insertAction(reportId, appealId, actorId, appellantId,
                overturned ? ActionType.APPEAL_OVERTURNED : ActionType.APPEAL_UPHELD, reason, null, now);
        if (overturned) {
            jdbcTemplate.update("""
                    UPDATE user_sanctions SET lifted_at = ?, lifted_by_action_id = ?
                    WHERE action_id = ? AND lifted_at IS NULL
                    """, Timestamp.from(now), decisionId, actionId);
        }
        jdbcTemplate.update("""
                UPDATE moderation_appeals
                SET status = ?, decided_at = ?, decided_by = ?, decision_reason = ?
                WHERE id = ?
                """, request.outcome().name(), Timestamp.from(now), actorId, reason, appealId);
        return jdbcTemplate.query(APPEAL_SELECT + " WHERE ap.id = ?", ModerationService::mapAppeal, appealId)
                .get(0);
    }

    // ---- Helpers ----

    private static final String QUEUE_SELECT = """
            SELECT r.*, rp.username AS reporter_username, tp.username AS target_username,
                   (SELECT COUNT(*) FROM moderation_reports o
                    WHERE o.target_user_id = r.target_user_id AND o.status IN ('OPEN', 'UNDER_REVIEW'))
                       AS open_against_target
            FROM moderation_reports r
            JOIN player_profiles rp ON rp.user_id = r.reporter_user_id
            JOIN player_profiles tp ON tp.user_id = r.target_user_id
            """;

    private static final String APPEAL_SELECT = """
            SELECT ap.*, a.report_id, a.action, a.reason AS action_reason, a.actor_user_id,
                   a.sanction_ends_at, actor.username AS actor_username, appellant.username AS appellant_username
            FROM moderation_appeals ap
            JOIN moderation_actions a ON a.id = ap.action_id
            JOIN player_profiles actor ON actor.user_id = a.actor_user_id
            JOIN player_profiles appellant ON appellant.user_id = ap.appellant_user_id
            """;

    private record LockedReport(UUID id, UUID targetUserId) {
    }

    private LockedReport lockOpenReport(UUID reportId) {
        List<Object[]> rows = jdbcTemplate.query("""
                SELECT status, target_user_id FROM moderation_reports WHERE id = ? FOR UPDATE
                """, (rs, row) -> new Object[] {rs.getString("status"), rs.getObject("target_user_id", UUID.class)},
                reportId);
        if (rows.isEmpty()) {
            throw new ApiException(HttpStatus.NOT_FOUND, ErrorCode.NOT_FOUND, "Report not found");
        }
        ReportStatus status = ReportStatus.valueOf((String) rows.get(0)[0]);
        if (status != ReportStatus.OPEN && status != ReportStatus.UNDER_REVIEW) {
            throw new ApiException(HttpStatus.CONFLICT, ErrorCode.REPORT_ALREADY_CLOSED);
        }
        return new LockedReport(reportId, (UUID) rows.get(0)[1]);
    }

    private static void requireNotAboutSelf(UUID actorId, UUID targetUserId) {
        if (actorId.equals(targetUserId)) {
            throw new ApiException(HttpStatus.FORBIDDEN, ErrorCode.FORBIDDEN, "Moderators cannot decide cases about themselves");
        }
    }

    private UUID insertAction(
            UUID reportId,
            UUID appealId,
            UUID actorId,
            UUID targetUserId,
            ActionType action,
            String reason,
            Instant sanctionEndsAt,
            Instant occurredAt) {
        UUID id = UUID.randomUUID();
        jdbcTemplate.update("""
                INSERT INTO moderation_actions
                    (id, report_id, appeal_id, actor_user_id, target_user_id, action, reason, sanction_ends_at,
                     occurred_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """, id, reportId, appealId, actorId, targetUserId, action.name(), reason,
                sanctionEndsAt == null ? null : Timestamp.from(sanctionEndsAt), Timestamp.from(occurredAt));
        return id;
    }

    private static String normalizeReason(String reason) {
        String trimmed = reason == null ? "" : reason.trim();
        if (trimmed.length() < 5 || trimmed.length() > 500) {
            throw new ApiException(HttpStatus.BAD_REQUEST, ErrorCode.BAD_REQUEST, "A reason of 5 to 500 characters is required");
        }
        return trimmed;
    }

    private ReportResponse findOwnReport(UUID reportId) {
        return jdbcTemplate.query("SELECT * FROM moderation_reports WHERE id = ?",
                ModerationService::mapOwnReport, reportId).get(0);
    }

    private QueueReportResponse findQueueReport(UUID reportId) {
        List<ActionResponse> history = jdbcTemplate.query(ACTION_SELECT + """
                 WHERE a.report_id = ? ORDER BY a.occurred_at, a.event_seq
                """, ModerationService::mapAction, reportId);
        return jdbcTemplate.query(QUEUE_SELECT + " WHERE r.id = ?", (rs, row) -> mapQueueReport(rs, history),
                        reportId).stream().findFirst()
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, ErrorCode.NOT_FOUND, "Report not found"));
    }

    private static final String ACTION_SELECT = """
            SELECT a.*, p.username AS actor_username
            FROM moderation_actions a JOIN player_profiles p ON p.user_id = a.actor_user_id
            """;

    private ActionResponse findAction(UUID actionId) {
        return jdbcTemplate.query(ACTION_SELECT + " WHERE a.id = ?", ModerationService::mapAction, actionId).get(0);
    }

    private static ReportResponse mapOwnReport(ResultSet rs, int row) throws SQLException {
        return new ReportResponse(
                rs.getObject("id", UUID.class),
                ReportTargetType.valueOf(rs.getString("target_type")),
                rs.getObject("target_id", UUID.class),
                ReportReason.valueOf(rs.getString("reason_code")),
                rs.getString("details"),
                ReportStatus.valueOf(rs.getString("status")),
                instant(rs, "created_at"),
                instant(rs, "resolved_at"));
    }

    private static QueueReportResponse mapQueueReport(ResultSet rs, List<ActionResponse> history)
            throws SQLException {
        return new QueueReportResponse(
                rs.getObject("id", UUID.class),
                ReportTargetType.valueOf(rs.getString("target_type")),
                rs.getObject("target_id", UUID.class),
                rs.getObject("target_user_id", UUID.class),
                rs.getString("target_username"),
                rs.getObject("reporter_user_id", UUID.class),
                rs.getString("reporter_username"),
                ReportReason.valueOf(rs.getString("reason_code")),
                rs.getString("details"),
                ReportStatus.valueOf(rs.getString("status")),
                rs.getObject("reviewer_user_id", UUID.class),
                rs.getInt("open_against_target"),
                instant(rs, "created_at"),
                instant(rs, "resolved_at"),
                history,
                rs.getString("evidence"));
    }

    private static ActionResponse mapAction(ResultSet rs, int row) throws SQLException {
        return new ActionResponse(
                rs.getObject("id", UUID.class),
                rs.getObject("report_id", UUID.class),
                rs.getObject("appeal_id", UUID.class),
                rs.getObject("actor_user_id", UUID.class),
                rs.getString("actor_username"),
                rs.getObject("target_user_id", UUID.class),
                ActionType.valueOf(rs.getString("action")),
                rs.getString("reason"),
                instant(rs, "sanction_ends_at"),
                instant(rs, "occurred_at"));
    }

    private static AppealResponse mapAppeal(ResultSet rs, int row) throws SQLException {
        return new AppealResponse(
                rs.getObject("id", UUID.class),
                rs.getObject("action_id", UUID.class),
                rs.getObject("report_id", UUID.class),
                ActionType.valueOf(rs.getString("action")),
                rs.getString("action_reason"),
                rs.getObject("actor_user_id", UUID.class),
                rs.getString("actor_username"),
                instant(rs, "sanction_ends_at"),
                rs.getObject("appellant_user_id", UUID.class),
                rs.getString("appellant_username"),
                rs.getString("message"),
                AppealStatus.valueOf(rs.getString("status")),
                instant(rs, "created_at"),
                instant(rs, "decided_at"),
                rs.getObject("decided_by", UUID.class),
                rs.getString("decision_reason"));
    }

    private static Instant instant(ResultSet rs, String column) throws SQLException {
        Timestamp value = rs.getTimestamp(column);
        return value == null ? null : value.toInstant();
    }
}
