package app.ekipa.api.team;

import jakarta.validation.constraints.Size;
import java.time.Instant;

/** Every field is optional; fields left out keep their current value. */
public record TeamAvailabilityUpdateRequest(
        TeamAvailabilityMode mode,
        @Size(max = 120) String city,
        @Size(max = 80) String platform,
        @Size(max = 280) String message,
        Instant expiresAt,
        TeamAvailabilityStatus status) {
}
