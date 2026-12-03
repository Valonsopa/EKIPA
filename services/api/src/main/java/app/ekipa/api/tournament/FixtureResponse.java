package app.ekipa.api.tournament;

import java.util.List;
import java.util.UUID;

/**
 * One tournament game. {@code viewerRoles} holds REFEREE (assigned to this fixture), HOME_MANAGER and AWAY_MANAGER
 * (owner or captain of that team). Teams are null while a knockout fixture waits for the round before; a BYE has
 * only a home team, who advances without playing.
 */
public record FixtureResponse(
        UUID id,
        FixtureStage stage,
        String groupLabel,
        int round,
        int slot,
        UUID homeTeamId,
        String homeTeamName,
        UUID awayTeamId,
        String awayTeamName,
        FixtureStatus status,
        Integer homeScore,
        Integer awayScore,
        UUID winnerTeamId,
        UUID refereeUserId,
        String refereeUsername,
        FixtureResultResponse result,
        List<String> viewerRoles) {
}
