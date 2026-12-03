package app.ekipa.api.tournament;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** Closes a dispute under review with the final score, which verifies the result. */
public record DisputeResolveRequest(
        @NotNull @Min(0) @Max(999) Integer homeScore,
        @NotNull @Min(0) @Max(999) Integer awayScore,
        @Size(max = 500) String note) {
}
