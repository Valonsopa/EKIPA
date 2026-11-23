package app.ekipa.api.team;

import jakarta.validation.constraints.NotBlank;

public record OfficialTeamRoleRequest(@NotBlank String role) {
}
