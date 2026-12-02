package app.ekipa.api.teammatch;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** The text read from a player's QR code. */
public record QrCheckInRequest(@NotBlank @Size(max = 200) String token) {
}
