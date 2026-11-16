package app.ekipa.api.availability;

import java.time.Instant;
import java.util.UUID;

public record AvailabilityMatchResponse(
        UUID sourceAvailabilityId,
        UUID id,
        UUID userId,
        String username,
        String displayName,
        String activitySlug,
        AvailabilityMode sourceMode,
        AvailabilityMode mode,
        String city,
        String message,
        Instant expiresAt,
        boolean sameCity,
        Instant availableFrom,
        Instant availableUntil,
        String platform) {
}
