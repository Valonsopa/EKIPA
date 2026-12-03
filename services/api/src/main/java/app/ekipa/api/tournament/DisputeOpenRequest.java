package app.ekipa.api.tournament;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record DisputeOpenRequest(@NotBlank @Size(max = 500) String reason) {
}
