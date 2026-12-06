package app.ekipa.api.availability;

import java.time.Instant;
import java.util.UUID;

public record FriendReadyResponse(UUID userId, String username, String displayName, String activitySlug, Instant expiresAt) {
}
