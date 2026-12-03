package app.ekipa.api.rating;

import java.util.UUID;

/** One team or player on a season leaderboard; {@code name} is the team name or the player's username. */
public record LeaderboardEntry(
        int position,
        UUID subjectId,
        String name,
        int rating,
        int gamesPlayed,
        int wins,
        int draws,
        int losses) {
}
