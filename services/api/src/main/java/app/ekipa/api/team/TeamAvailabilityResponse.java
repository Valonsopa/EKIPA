package app.ekipa.api.team;

import java.time.Instant;
import java.util.UUID;

public record TeamAvailabilityResponse(
        UUID id,
        UUID teamId,
        String teamName,
        String ownerUsername,
        String activitySlug,
        String activityName,
        int memberCount,
        TeamAvailabilityMode mode,
        String formatCode,
        String city,
        String platform,
        String message,
        TeamAvailabilityStatus status,
        Instant availableFrom,
        Instant availableUntil,
        Instant expiresAt,
        Instant createdAt,
        Instant updatedAt,
        OfficialTeamViewerStatus viewerStatus) {
}
