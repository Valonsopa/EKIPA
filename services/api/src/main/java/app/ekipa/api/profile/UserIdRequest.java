package app.ekipa.api.profile;

import jakarta.validation.constraints.NotNull;
import java.util.UUID;

public record UserIdRequest(@NotNull UUID userId) {
}
