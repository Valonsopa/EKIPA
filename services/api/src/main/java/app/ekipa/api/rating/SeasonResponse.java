package app.ekipa.api.rating;

import java.time.Instant;
import java.util.UUID;

/** A rating season. {@code carryOverPercent} is the share of the previous season's ratings kept at its start. */
public record SeasonResponse(
        UUID id,
        String activitySlug,
        String name,
        SeasonStatus status,
        int baseRating,
        int carryOverPercent,
        Instant startedAt,
        Instant endedAt) {
}
