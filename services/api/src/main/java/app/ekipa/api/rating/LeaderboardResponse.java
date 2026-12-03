package app.ekipa.api.rating;

import java.util.List;
import java.util.UUID;

/** The highest ratings of the activity's active season; empty when no season is active. */
public record LeaderboardResponse(
        String activitySlug,
        UUID seasonId,
        String seasonName,
        SubjectType subjectType,
        List<LeaderboardEntry> entries) {
}
