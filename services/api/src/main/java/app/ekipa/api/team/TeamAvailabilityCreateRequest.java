package app.ekipa.api.team;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;

public record TeamAvailabilityCreateRequest(
        @NotNull TeamAvailabilityMode mode,
        @Size(max = 40) String formatCode,
        @Size(max = 120) String city,
        @Size(max = 80) String platform,
        @Size(max = 280) String message,
        Instant availableFrom,
        Instant availableUntil,
        @NotNull Instant expiresAt) {
}
