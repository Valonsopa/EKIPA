package app.ekipa.api.tournament;

import java.util.UUID;

/** A registered team; {@code seed} and {@code groupLabel} are set when the tournament starts. */
public record TournamentTeamResponse(UUID teamId, String name, Integer seed, String groupLabel, int rating) {
}
