package app.ekipa.api.match;

import java.time.Instant;
import java.util.UUID;

public record CasualMatchResultResponse(
        UUID matchId,
        String resultText,
        UUID submittedBy,
        Instant submittedAt) {}
