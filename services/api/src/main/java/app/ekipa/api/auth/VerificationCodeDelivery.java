package app.ekipa.api.auth;

import java.util.Optional;
import java.util.UUID;

public interface VerificationCodeDelivery {
    boolean isAvailable();

    void send(UUID userId, String email, String code);

    Optional<String> debugCodeFor(UUID userId);
}
