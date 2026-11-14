package app.ekipa.api.auth;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.util.UUID;

public record RegistrationResponse(
        UUID userId,
        String email,
        boolean verificationRequired,
        @JsonInclude(JsonInclude.Include.NON_NULL) String debugVerificationCode) {
}
