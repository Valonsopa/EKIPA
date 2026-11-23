package app.ekipa.api.team;

import jakarta.validation.constraints.NotNull;
import java.util.UUID;

public record OfficialTeamInviteRequest(@NotNull UUID userId) {
}
