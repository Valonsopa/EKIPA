package app.ekipa.api.squad;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record CasualSquadCreateRequest(
        @NotBlank @Size(max = 80) String activitySlug,
        @NotBlank @Size(max = 40) String formatCode,
        @NotBlank @Size(min = 3, max = 100) String name,
        @Size(max = 500) String description,
        @Min(2) @Max(16) int maxMembers) {
}
