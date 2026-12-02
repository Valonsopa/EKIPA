package app.ekipa.api.teammatch;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.UUID;

/** A challenge from the home team (managed by the caller) to the away team. */
public record TeamMatchCreateRequest(
        @NotNull UUID homeTeamId,
        @NotNull UUID awayTeamId,
        @NotNull Instant startAt,
        @NotNull Instant endAt,
        @Size(max = 160) String location,
        @Size(max = 280) String message) {
}
