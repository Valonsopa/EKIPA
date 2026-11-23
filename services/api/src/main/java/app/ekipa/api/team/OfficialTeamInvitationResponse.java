package app.ekipa.api.team;

import java.time.Instant;
import java.util.UUID;

public record OfficialTeamInvitationResponse(
        UUID id,
        UUID teamId,
        String teamName,
        String activitySlug,
        UUID inviterUserId,
        String inviterUsername,
        UUID inviteeUserId,
        String inviteeUsername,
        String status,
        boolean incoming,
        Instant expiresAt,
        Instant createdAt,
        Instant updatedAt) {
}
