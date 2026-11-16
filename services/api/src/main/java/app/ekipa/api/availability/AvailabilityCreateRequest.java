package app.ekipa.api.availability;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;

public record AvailabilityCreateRequest(
        @NotBlank String activitySlug,
        @NotNull AvailabilityMode mode,
        @Size(max = 280) String message,
        @NotNull AvailabilityVisibility visibility,
        @NotNull Instant expiresAt,
        Instant availableFrom,
        Instant availableUntil,
        @Size(max = 80) String platform) {
}
