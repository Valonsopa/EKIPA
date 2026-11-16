package app.ekipa.api.match;

import jakarta.validation.constraints.NotNull;
import java.util.UUID;

public record MatchInviteRequest(@NotNull UUID userId) {
}
