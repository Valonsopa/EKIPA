package app.ekipa.api.match;

import java.time.Instant;
import java.util.UUID;

public record MatchInvitationResponse(
        UUID id,
        UUID matchId,
        String matchTitle,
        String activitySlug,
        UUID inviterUserId,
        String inviterUsername,
        UUID inviteeUserId,
        String inviteeUsername,
        MatchInvitationStatus status,
        boolean incoming,
        Instant expiresAt,
        Instant createdAt,
        Instant updatedAt) {
}
