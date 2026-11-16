package app.ekipa.api.search;

import java.time.Instant;
import java.util.List;

public record SearchResult(
        SearchResultType type,
        String id,
        String title,
        String subtitle,
        String activitySlug,
        String username,
        String city,
        String bio,
        String mode,
        String message,
        List<String> activitySlugs,
        Instant availableFrom,
        Instant availableUntil,
        String platform,
        Instant matchStartAt,
        Instant matchEndAt,
        Integer maxPlayers,
        Integer participantCount,
        Integer availableSpots) {
}
