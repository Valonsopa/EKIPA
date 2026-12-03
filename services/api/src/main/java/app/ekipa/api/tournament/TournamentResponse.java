package app.ekipa.api.tournament;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * A tournament with its teams, group tables and every fixture (group games and the knockout bracket).
 * {@code viewerRoles} holds ORGANISER for the organiser.
 */
public record TournamentResponse(
        UUID id,
        String activitySlug,
        String name,
        TournamentFormat format,
        int groupCount,
        int advancePerGroup,
        TournamentStatus status,
        UUID organiserUserId,
        String organiserUsername,
        UUID championTeamId,
        String championTeamName,
        List<String> viewerRoles,
        List<TournamentTeamResponse> teams,
        List<GroupStandingsResponse> groups,
        List<FixtureResponse> fixtures,
        Instant createdAt) {
}
