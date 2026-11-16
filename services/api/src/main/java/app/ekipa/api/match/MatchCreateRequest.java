package app.ekipa.api.match;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;

public record MatchCreateRequest(
        @NotBlank @Size(max = 80) String activitySlug,
        @NotBlank @Size(max = 120) String title,
        @Size(max = 500) String description,
        @NotNull Instant startAt,
        @NotNull Instant endAt,
        @Min(2) @Max(64) int maxPlayers) {}
