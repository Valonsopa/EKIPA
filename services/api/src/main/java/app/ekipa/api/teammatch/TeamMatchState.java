package app.ekipa.api.teammatch;

import java.time.Instant;
import java.util.UUID;

/** The stored facts about one team match that the rules need. */
record TeamMatchState(
        UUID id,
        String activitySlug,
        UUID homeTeamId,
        UUID awayTeamId,
        UUID homeOwnerId,
        UUID awayOwnerId,
        UUID challengedByUserId,
        UUID refereeUserId,
        Instant startAt,
        Instant endAt,
        TeamMatchStatus status) {
}
