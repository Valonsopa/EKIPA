package app.ekipa.api.match;

import java.time.Instant;
import java.util.UUID;

public record MatchParticipantResponse(
        UUID userId,
        String username,
        String displayName,
        Instant joinedAt,
        Instant checkedInAt) {}
