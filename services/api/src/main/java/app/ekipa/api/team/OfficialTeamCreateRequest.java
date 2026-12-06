package app.ekipa.api.team;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record OfficialTeamCreateRequest(
        @NotBlank @Size(max = 80) String activitySlug,
        @NotBlank @Size(min = 3, max = 100) String name,
        @Size(max = 500) String description,
        @Size(max = 40) String cityId,
        Boolean recruiting) {
}
