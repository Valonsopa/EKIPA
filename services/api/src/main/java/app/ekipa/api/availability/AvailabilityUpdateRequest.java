package app.ekipa.api.availability;

import jakarta.validation.constraints.Size;
import java.time.Instant;

public record AvailabilityUpdateRequest(
        @Size(max = 280) String message,
        AvailabilityVisibility visibility,
        Instant expiresAt,
        AvailabilityStatus status) {
}
