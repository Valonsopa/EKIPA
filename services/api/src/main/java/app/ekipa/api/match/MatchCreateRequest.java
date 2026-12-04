package app.ekipa.api.match;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.UUID;

/**
 * POST /v1/matches. {@code city}, {@code place}, {@code venueId} and {@code format} are optional (contract section
 * 3); with a venue and no city/place, the venue's city and name are used.
 */
public record MatchCreateRequest(
        @NotBlank @Size(max = 80) String activitySlug,
        @NotBlank @Size(max = 120) String title,
        @Size(max = 500) String description,
        @NotNull Instant startAt,
        @NotNull Instant endAt,
        @Min(2) @Max(64) int maxPlayers,
        @Size(min = 2, max = 60) String city,
        @Size(max = 120) String place,
        UUID venueId,
        @Pattern(regexp = "^[0-9]{1,2}v[0-9]{1,2}$") String format) {
}
