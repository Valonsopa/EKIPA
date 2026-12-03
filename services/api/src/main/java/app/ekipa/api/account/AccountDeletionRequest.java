package app.ekipa.api.account;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** The current password confirms that the account holder, not someone holding an unlocked phone, asks for deletion. */
public record AccountDeletionRequest(@NotBlank @Size(max = 72) String password) {
}
