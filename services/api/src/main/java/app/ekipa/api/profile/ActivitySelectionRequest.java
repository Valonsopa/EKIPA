package app.ekipa.api.profile;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;

public record ActivitySelectionRequest(@NotNull @Size(max = 10) List<@NotBlank String> activitySlugs) {
}
