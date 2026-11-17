package app.ekipa.api.squad;

import java.time.Instant;
import java.util.UUID;

public record CasualSquadResponse(
        UUID id,
        UUID ownerId,
        String ownerUsername,
        String activitySlug,
        String activityName,
        String formatCode,
        String name,
        String description,
        int maxMembers,
        int memberCount,
        CasualSquadStatus status,
        CasualSquadViewerStatus viewerStatus,
        Instant createdAt) {
}
