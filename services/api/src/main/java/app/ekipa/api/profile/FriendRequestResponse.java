package app.ekipa.api.profile;

import java.time.Instant;
import java.util.UUID;

public record FriendRequestResponse(
        UUID userId,
        String username,
        String displayName,
        String status,
        boolean incoming,
        Instant updatedAt) {
}
