package app.ekipa.api.team;

import java.time.Instant;
import java.util.UUID;

public record TeamCreatorLicenseResponse(
        UUID id,
        UUID userId,
        String username,
        String activitySlug,
        UUID grantedBy,
        Instant grantedAt,
        Instant expiresAt,
        Instant revokedAt) {}
