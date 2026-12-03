package app.ekipa.api.tournament;

import java.time.Instant;
import java.util.UUID;

/** The submitted score of a fixture; only a VERIFIED result has changed ratings. */
public record FixtureResultResponse(
        UUID id,
        ResultStatus status,
        int homeScore,
        int awayScore,
        UUID submittedByUserId,
        UUID verifiedByUserId,
        Instant verifiedAt,
        DisputeResponse dispute) {
}
