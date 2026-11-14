package app.ekipa.api.auth;

import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentMap;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

@Component
@Profile({"dev", "test"})
public class MockVerificationCodeDelivery implements VerificationCodeDelivery {
    private final ConcurrentMap<UUID, String> codes = new ConcurrentHashMap<>();

    @Override
    public boolean isAvailable() {
        return true;
    }

    @Override
    public void send(UUID userId, String email, String code) {
        codes.put(userId, code);
    }

    @Override
    public Optional<String> debugCodeFor(UUID userId) {
        return Optional.ofNullable(codes.remove(userId));
    }
}
