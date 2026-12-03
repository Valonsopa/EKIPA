package app.ekipa.api.rating;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * Starts a new season; {@code carryOverPercent} 0 resets every rating to the base, 100 keeps them unchanged, and
 * leaving it out uses {@link EloRating#DEFAULT_CARRY_OVER_PERCENT}.
 */
public record SeasonStartRequest(
        @NotBlank @Size(max = 80) String activitySlug,
        @NotBlank @Size(max = 80) String name,
        @Min(0) @Max(100) Integer carryOverPercent) {
}
