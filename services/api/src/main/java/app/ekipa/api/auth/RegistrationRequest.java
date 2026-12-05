package app.ekipa.api.auth;

import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;

public record RegistrationRequest(
        @NotBlank @Email @Size(max = 320) String email,
        @NotBlank @Size(min = 8, max = 72) String password,
        @NotBlank @Pattern(regexp = "^[A-Za-z0-9_]{3,30}$") String username,
        @NotBlank @Size(max = 80) String displayName,
        @NotBlank @Pattern(regexp = "^(sq|mk|en)$") String locale,
        @AssertTrue boolean ageConfirmed,
        /** Optional for older clients; when present the player must be at least 18 today. */
        LocalDate dateOfBirth) {
}
