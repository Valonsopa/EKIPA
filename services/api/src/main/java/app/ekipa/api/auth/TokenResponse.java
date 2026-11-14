package app.ekipa.api.auth;

import java.time.Instant;
import java.util.UUID;

public record TokenResponse(
        UUID sessionId,
        String accessToken,
        String refreshToken,
        Instant accessExpiresAt,
        Instant refreshExpiresAt) {
}
