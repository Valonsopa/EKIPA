package app.ekipa.api.tournament;

import java.util.UUID;

/** One line of a group table; {@code qualifies} marks the places that reach the knockout bracket. */
public record StandingRowResponse(
        int position,
        UUID teamId,
        String teamName,
        int seed,
        int played,
        int won,
        int drawn,
        int lost,
        int goalsFor,
        int goalsAgainst,
        int goalDifference,
        int points,
        boolean qualifies) {
}
