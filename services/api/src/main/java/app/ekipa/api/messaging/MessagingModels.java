package app.ekipa.api.messaging;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.UUID;

public final class MessagingModels {
    private MessagingModels() {
    }

    public record OpenRequest(@NotBlank String kind, UUID userId, UUID matchId, UUID teamId) {
    }

    public record SendRequest(@NotBlank @Size(max = 2000) String body, @NotBlank @Size(max = 64) String clientId) {
    }

    public record MuteRequest(boolean muted) {
    }

    public record MessageResponse(UUID id, UUID conversationId, UUID senderId, String senderName, String body,
            String clientId, Instant createdAt) {
    }

    public record ConversationResponse(UUID id, String kind, String title, UUID matchId, UUID teamId, UUID otherUserId,
            boolean muted, int unread, MessageResponse last) {
    }
}
