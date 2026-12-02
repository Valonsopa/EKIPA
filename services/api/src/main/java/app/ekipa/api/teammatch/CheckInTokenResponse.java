package app.ekipa.api.teammatch;

import java.time.Instant;
import java.util.UUID;

/** A short-lived, single-use QR check-in token for the calling player. */
public record CheckInTokenResponse(UUID matchId, UUID userId, String token, Instant expiresAt) {
}
