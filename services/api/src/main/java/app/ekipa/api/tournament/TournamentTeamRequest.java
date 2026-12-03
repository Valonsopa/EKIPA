package app.ekipa.api.tournament;

import jakarta.validation.constraints.NotNull;
import java.util.UUID;

public record TournamentTeamRequest(@NotNull UUID teamId) {
}
