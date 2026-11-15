package app.ekipa.api.availability;

import java.time.Instant;
import java.util.UUID;

public record AvailabilityInvitationResponse(
        UUID id,
        UUID availabilityId,
        UUID ownerUserId,
        String ownerUsername,
        String ownerDisplayName,
        UUID inviteeUserId,
        String inviteeUsername,
        String inviteeDisplayName,
        String activitySlug,
        AvailabilityMode mode,
        String message,
        AvailabilityInvitationStatus status,
        boolean incoming,
        Instant expiresAt,
        Instant createdAt,
        Instant updatedAt) {
}
