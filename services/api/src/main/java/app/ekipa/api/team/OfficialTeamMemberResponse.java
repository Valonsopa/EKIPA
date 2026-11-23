package app.ekipa.api.team;

import java.time.Instant;
import java.util.UUID;

public record OfficialTeamMemberResponse(
        UUID userId,
        String username,
        String displayName,
        String role,
        Instant joinedAt) {
}
