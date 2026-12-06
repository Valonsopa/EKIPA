package app.ekipa.api.moderation;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** Requests, responses and states of reports, moderation decisions and appeals (AC-19). */
public final class ModerationModels {
    private ModerationModels() {
    }

    /** What a report is about. The person responsible is the user, the post author, the organiser or the owner. */
    public enum ReportTargetType { USER, POST, MATCH, TEAM, MESSAGE, STORY }

    public enum ReportReason { SPAM, HARASSMENT, HATE, CHEATING, INAPPROPRIATE, IMPERSONATION, OTHER }

    /** OPEN -> UNDER_REVIEW -> ACTIONED or DISMISSED. A report never causes a sanction by itself. */
    public enum ReportStatus { OPEN, UNDER_REVIEW, ACTIONED, DISMISSED }

    /** Everything written to the audit log. */
    public enum ActionType { REVIEW_STARTED, WARN, MUTE, SUSPEND, DISMISS, APPEAL_UPHELD, APPEAL_OVERTURNED }

    /** What a moderator can decide on a report. */
    public enum Decision { WARN, MUTE, SUSPEND, DISMISS }

    public enum AppealStatus { OPEN, UPHELD, OVERTURNED }

    public enum AppealOutcome { UPHELD, OVERTURNED }

    public record ReportCreateRequest(
            @NotNull ReportTargetType targetType,
            @NotNull UUID targetId,
            @NotNull ReportReason reasonCode,
            @Size(max = 1000) String details) {
    }

    /** A report as its reporter sees it: the state, never the sanction taken against someone else. */
    public record ReportResponse(
            UUID id,
            ReportTargetType targetType,
            UUID targetId,
            ReportReason reasonCode,
            String details,
            ReportStatus status,
            Instant createdAt,
            Instant resolvedAt) {
    }

    public record DecisionRequest(
            @NotNull Decision action,
            @NotBlank @Size(min = 5, max = 500) String reason,
            @Min(1) @Max(8760) Integer durationHours) {
    }

    public record AppealCreateRequest(@NotBlank @Size(min = 10, max = 1000) String message) {
    }

    public record AppealDecisionRequest(
            @NotNull AppealOutcome outcome,
            @NotBlank @Size(min = 5, max = 500) String reason) {
    }

    /** One audit-log entry: who did what, when and why. */
    public record ActionResponse(
            UUID id,
            UUID reportId,
            UUID appealId,
            UUID actorUserId,
            String actorUsername,
            UUID targetUserId,
            ActionType action,
            String reason,
            Instant sanctionEndsAt,
            Instant occurredAt) {
    }

    /** A report in the moderation queue, with its audit history. */
    public record QueueReportResponse(
            UUID id,
            ReportTargetType targetType,
            UUID targetId,
            UUID targetUserId,
            String targetUsername,
            UUID reporterUserId,
            String reporterUsername,
            ReportReason reasonCode,
            String details,
            ReportStatus status,
            UUID reviewerUserId,
            int openReportsAgainstTarget,
            Instant createdAt,
            Instant resolvedAt,
            List<ActionResponse> history,
            /** For a MESSAGE report: the reported text as it was when reported. */
            String evidence) {
    }

    public record AppealResponse(
            UUID id,
            UUID actionId,
            UUID reportId,
            ActionType action,
            String actionReason,
            UUID actionActorUserId,
            String actionActorUsername,
            Instant sanctionEndsAt,
            UUID appellantUserId,
            String appellantUsername,
            String message,
            AppealStatus status,
            Instant createdAt,
            Instant decidedAt,
            UUID decidedBy,
            String decisionReason) {
    }

    /** A warning, mute or suspension as the person it was taken against sees it. */
    public record MyDecisionResponse(
            UUID actionId,
            ActionType action,
            String reason,
            Instant occurredAt,
            Instant sanctionEndsAt,
            boolean active,
            Instant liftedAt,
            MyAppealResponse appeal) {
    }

    public record MyAppealResponse(
            UUID id,
            String message,
            AppealStatus status,
            Instant createdAt,
            Instant decidedAt,
            String decisionReason) {
    }

    public record MyModerationResponse(
            Instant mutedUntil,
            Instant suspendedUntil,
            List<MyDecisionResponse> decisions,
            List<ReportResponse> reports) {
    }
}
