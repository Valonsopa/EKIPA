package app.ekipa.api.teammatch;

import java.time.Instant;
import java.util.UUID;

public record NoShowReportResponse(
        UUID id,
        UUID matchId,
        UUID reporterUserId,
        UUID reportedUserId,
        String reporterRole,
        String note,
        String status,
        Instant createdAt) {
}
