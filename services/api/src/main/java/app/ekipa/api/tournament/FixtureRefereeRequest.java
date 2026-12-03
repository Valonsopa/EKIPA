package app.ekipa.api.tournament;

import jakarta.validation.constraints.NotNull;
import java.util.UUID;

public record FixtureRefereeRequest(@NotNull UUID userId) {
}
