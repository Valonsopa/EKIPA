package app.ekipa.api.availability;

import java.time.Instant;
import java.util.UUID;

public record AvailabilityResponse(
        UUID id,
        UUID userId,
        String username,
        String displayName,
        String activitySlug,
        AvailabilityMode mode,
        String message,
        AvailabilityVisibility visibility,
        AvailabilityStatus status,
        Instant expiresAt,
        Instant createdAt,
        Instant availableFrom,
        Instant availableUntil,
        String platform) {
}
