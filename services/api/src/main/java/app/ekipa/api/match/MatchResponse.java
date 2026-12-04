package app.ekipa.api.match;

import java.time.Instant;
import java.util.UUID;

public record MatchResponse(
        UUID id,
        UUID ownerId,
        String ownerUsername,
        String ownerDisplayName,
        String activitySlug,
        String title,
        String description,
        Instant startAt,
        Instant endAt,
        int maxPlayers,
        int participantCount,
        int availableSpots,
        MatchStatus status,
        MatchViewerStatus viewerStatus,
        Instant offerExpiresAt,
        String resultText,
        Instant resultSubmittedAt,
        Instant createdAt,
        String city,
        String place,
        UUID venueId,
        String format) {}
