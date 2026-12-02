package app.ekipa.api.teammatch;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * A team-vs-team match as the viewer sees it. {@code viewerRoles} holds HOME_MANAGER and/or AWAY_MANAGER
 * (owner or captain of that team), REFEREE (assigned referee) and PLAYER (on the locked roster).
 * {@code roster} is empty until the away team accepts and the roster is locked.
 */
public record TeamMatchResponse(
        UUID id,
        String activitySlug,
        UUID homeTeamId,
        String homeTeamName,
        UUID awayTeamId,
        String awayTeamName,
        UUID challengedByUserId,
        UUID refereeUserId,
        String refereeUsername,
        Instant startAt,
        Instant endAt,
        String location,
        String message,
        TeamMatchStatus status,
        Instant rosterLockedAt,
        Instant checkInOpensAt,
        List<String> viewerRoles,
        List<TeamMatchRosterEntry> roster,
        Instant createdAt) {
}
