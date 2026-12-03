package app.ekipa.api.tournament;

import java.time.Instant;
import java.util.UUID;

public record DisputeResponse(
        UUID id,
        DisputeStatus status,
        String reason,
        UUID openedByUserId,
        UUID reviewerUserId,
        String resolutionNote,
        Instant openedAt,
        Instant closedAt) {
}
