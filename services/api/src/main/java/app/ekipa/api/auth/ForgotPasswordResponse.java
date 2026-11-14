package app.ekipa.api.auth;

import com.fasterxml.jackson.annotation.JsonInclude;

public record ForgotPasswordResponse(
        boolean accepted,
        @JsonInclude(JsonInclude.Include.NON_NULL) String debugVerificationCode) {
}
