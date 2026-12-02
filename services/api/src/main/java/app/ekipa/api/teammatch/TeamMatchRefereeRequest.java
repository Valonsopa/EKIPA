package app.ekipa.api.teammatch;

import jakarta.validation.constraints.NotNull;
import java.util.UUID;

public record TeamMatchRefereeRequest(@NotNull UUID userId) {
}
