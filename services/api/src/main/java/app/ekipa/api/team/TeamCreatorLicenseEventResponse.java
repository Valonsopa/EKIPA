package app.ekipa.api.team;

import java.time.Instant;
import java.util.UUID;

public record TeamCreatorLicenseEventResponse(
        UUID id,
        UUID licenseId,
        UUID actorUserId,
        UUID targetUserId,
        String activitySlug,
        String action,
        Instant licenseExpiresAt,
        String reason,
        Instant occurredAt) {}
