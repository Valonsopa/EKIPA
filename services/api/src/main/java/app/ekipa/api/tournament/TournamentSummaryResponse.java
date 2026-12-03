package app.ekipa.api.tournament;

import java.time.Instant;
import java.util.UUID;

public record TournamentSummaryResponse(
        UUID id,
        String activitySlug,
        String name,
        TournamentFormat format,
        TournamentStatus status,
        int teamCount,
        UUID organiserUserId,
        String organiserUsername,
        String championTeamName,
        Instant createdAt) {
}
