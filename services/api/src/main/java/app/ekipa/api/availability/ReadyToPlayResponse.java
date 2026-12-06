package app.ekipa.api.availability;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** {@code active} is held by the server; {@code expiresAt} is when it switches itself off. */
public record ReadyToPlayResponse(boolean active, UUID availabilityId, String activitySlug, Instant expiresAt,
        List<Integer> allowedDurationMinutes, int defaultDurationMinutes) {
}
