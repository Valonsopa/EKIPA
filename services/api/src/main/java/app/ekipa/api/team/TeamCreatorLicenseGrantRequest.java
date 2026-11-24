package app.ekipa.api.team;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.UUID;

public record TeamCreatorLicenseGrantRequest(
        @NotNull UUID userId,
        @NotBlank @Size(max = 80) String activitySlug,
        Instant expiresAt,
        @NotBlank @Size(min = 5, max = 500) String reason) {}
