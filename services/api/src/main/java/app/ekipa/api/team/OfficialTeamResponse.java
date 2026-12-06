package app.ekipa.api.team;

import java.time.Instant;
import java.util.UUID;

public record OfficialTeamResponse(
        UUID id,
        UUID ownerId,
        String ownerUsername,
        String activitySlug,
        String activityName,
        String name,
        String description,
        OfficialTeamStatus status,
        int memberCount,
        OfficialTeamViewerStatus viewerStatus,
        String cityId,
        boolean recruiting,
        Instant createdAt) {
}
