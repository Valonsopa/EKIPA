package app.ekipa.api.availability;

import jakarta.validation.constraints.NotNull;
import java.util.UUID;

public record AvailabilityInviteRequest(@NotNull UUID userId) {
}
