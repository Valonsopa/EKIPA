package app.ekipa.api.tournament;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/**
 * A new tournament. KNOCKOUT ignores the group fields; GROUPS_KNOCKOUT needs {@code groupCount} groups of which the
 * best {@code advancePerGroup} teams reach the knockout bracket.
 */
public record TournamentCreateRequest(
        @NotBlank @Size(max = 80) String activitySlug,
        @NotBlank @Size(max = 120) String name,
        @NotNull TournamentFormat format,
        @Min(1) @Max(8) Integer groupCount,
        @Min(1) @Max(4) Integer advancePerGroup) {
}
