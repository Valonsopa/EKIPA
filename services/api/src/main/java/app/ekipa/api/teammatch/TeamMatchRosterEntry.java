package app.ekipa.api.teammatch;

import java.time.Instant;
import java.util.UUID;

/** One player on the locked roster of a team match. */
public record TeamMatchRosterEntry(
        UUID userId,
        String username,
        String displayName,
        UUID teamId,
        Instant checkedInAt,
        String checkInMethod,
        boolean reportedByViewer) {
}
