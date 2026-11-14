package app.ekipa.api.auth;

import java.time.Instant;
import java.util.UUID;

public record UserSessionResponse(
        UUID id,
        Instant createdAt,
        Instant lastUsedAt,
        Instant accessExpiresAt,
        boolean current) {
}
