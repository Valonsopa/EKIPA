package app.ekipa.api.admin;

import app.ekipa.api.tournament.TournamentStatus;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** Requests and responses of the admin panel API under {@code /v1/admin} (T07). */
public final class AdminModels {
    private AdminModels() {
    }

    /** ACTIVE, or the strongest restriction the account is under right now. */
    public enum UserStatus { ACTIVE, MUTED, SUSPENDED, DELETED }

    public enum StaffRole { SUPER_ADMIN, MODERATOR }

    /** A post is REMOVED once staff removed it, whatever state it was in. */
    public enum PostStatus { OPEN, CLOSED, EXPIRED, REMOVED }

    public enum MatchStatusFilter { OPEN, FULL, CANCELLED }

    /** Admin actions written to {@code admin_actions}; suspensions go to the moderation audit log instead. */
    public enum AdminActionType { USER_RESTORED, POST_REMOVED, MATCH_CANCELLED, TOURNAMENT_CANCELLED }

    public enum SubjectType { USER, POST, MATCH, TOURNAMENT }

    /** Where an audit entry is stored: the T06 moderation audit log or the admin action log. */
    public enum AuditSource { MODERATION, ADMIN }

    public record ReasonRequest(@NotBlank @Size(min = 5, max = 500) String reason) {
    }

    public record SuspendRequest(
            @NotBlank @Size(min = 5, max = 500) String reason,
            @NotNull @Min(1) @Max(8760) Integer durationHours) {
    }

    /** One audit entry: who did what to whom, when and why. */
    public record AuditEntry(
            UUID id,
            AuditSource source,
            String action,
            UUID actorUserId,
            String actorUsername,
            SubjectType subjectType,
            UUID subjectId,
            UUID targetUserId,
            String reason,
            Instant sanctionEndsAt,
            Instant occurredAt) {
    }

    /** A user in the admin list. {@code email} is only filled in for super admins. */
    public record UserSummary(
            UUID id,
            String username,
            String displayName,
            String email,
            boolean emailVerified,
            List<StaffRole> roles,
            UserStatus status,
            Instant mutedUntil,
            Instant suspendedUntil,
            int openReports,
            Instant createdAt,
            Instant deletedAt) {
    }

    public record UserDetail(
            UserSummary user,
            String city,
            String locale,
            List<String> activities,
            Instant deletionScheduledFor,
            int matchesOrganised,
            int teamsOwned,
            int reportsFiled,
            List<AuditEntry> history) {
    }

    public record PostSummary(
            UUID id,
            UUID authorUserId,
            String authorUsername,
            String activitySlug,
            String mode,
            String message,
            String visibility,
            PostStatus status,
            Instant expiresAt,
            Instant createdAt,
            Instant removedAt,
            int openReports) {
    }

    public record PostDetail(PostSummary post, List<AuditEntry> history) {
    }

    public record MatchSummary(
            UUID id,
            String title,
            String activitySlug,
            UUID ownerUserId,
            String ownerUsername,
            Instant startAt,
            Instant endAt,
            int maxPlayers,
            int participantCount,
            MatchStatusFilter status,
            int openReports,
            Instant createdAt) {
    }

    public record MatchParticipant(UUID userId, String username, Instant joinedAt) {
    }

    public record MatchDetail(
            MatchSummary match,
            String description,
            List<MatchParticipant> participants,
            int waitlistCount,
            List<AuditEntry> history) {
    }

    public record TournamentSummary(
            UUID id,
            String name,
            String activitySlug,
            UUID organiserUserId,
            String organiserUsername,
            String format,
            TournamentStatus status,
            int teamCount,
            Instant createdAt,
            Instant cancelledAt) {
    }

    public record TournamentTeam(UUID teamId, String name) {
    }

    public record TournamentDetail(
            TournamentSummary tournament,
            String cancelReason,
            List<TournamentTeam> teams,
            int fixtureCount,
            int completedFixtureCount,
            int openDisputes,
            List<AuditEntry> history) {
    }

    /** Counts for the admin dashboard. */
    public record Dashboard(
            long usersTotal,
            long usersNewLast7Days,
            long usersSuspended,
            long usersMuted,
            long pendingAccountDeletions,
            long openReports,
            long openAppeals,
            long openPosts,
            long upcomingMatches,
            long activeTournaments,
            long openDisputes,
            Instant generatedAt) {
    }
}
