package app.ekipa.api.media;

import java.util.Optional;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

@Component
@ConditionalOnProperty(name = "ekipa.media.background-removal", havingValue = "disabled", matchIfMissing = true)
public class UnavailableBackgroundRemover implements BackgroundRemover {
    @Override
    public boolean isAvailable() {
        return false;
    }

    @Override
    public Optional<byte[]> remove(byte[] png) {
        return Optional.empty();
    }
}
