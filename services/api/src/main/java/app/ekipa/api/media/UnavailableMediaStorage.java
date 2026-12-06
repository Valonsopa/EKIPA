package app.ekipa.api.media;

import java.util.Optional;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

/** Selected when {@code ekipa.media.provider} is unset or "disabled": uploads answer 503 and nothing is stored. */
@Component
@ConditionalOnProperty(name = "ekipa.media.provider", havingValue = "disabled", matchIfMissing = true)
public class UnavailableMediaStorage implements MediaStorage {
    @Override
    public boolean isAvailable() {
        return false;
    }

    @Override
    public void put(String key, byte[] data, String contentType) {
        throw new IllegalStateException("Media storage is not configured");
    }

    @Override
    public Optional<byte[]> get(String key) {
        return Optional.empty();
    }

    @Override
    public void delete(String key) {
        // Nothing was ever stored.
    }
}
