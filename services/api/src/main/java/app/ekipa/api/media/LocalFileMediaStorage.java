package app.ekipa.api.media;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Arrays;
import java.util.Optional;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Component;

/**
 * Development storage: files in a local folder ({@code ekipa.media.local-dir}, default {@code ./.media}). Selected
 * with {@code ekipa.media.provider=local}. It is not an object store: it refuses to start under the prod profile, so
 * production still needs the real provider decision (D10).
 */
@Component
@ConditionalOnProperty(name = "ekipa.media.provider", havingValue = "local")
public class LocalFileMediaStorage implements MediaStorage {
    private final Path root;

    public LocalFileMediaStorage(@Value("${ekipa.media.local-dir:./.media}") String dir, Environment environment) {
        if (Arrays.asList(environment.getActiveProfiles()).contains("prod")) {
            throw new IllegalStateException("ekipa.media.provider=local is for development only, not the prod profile");
        }
        this.root = Path.of(dir).toAbsolutePath().normalize();
    }

    @Override
    public boolean isAvailable() {
        return true;
    }

    /** Keys come from PortraitService ("portraits/<user>/<asset>.png"); anything leaving the folder is refused. */
    private Path resolve(String key) {
        Path path = root.resolve(key).normalize();
        if (!path.startsWith(root) || path.equals(root)) {
            throw new IllegalArgumentException("Invalid storage key");
        }
        return path;
    }

    @Override
    public void put(String key, byte[] data, String contentType) {
        Path path = resolve(key);
        try {
            Files.createDirectories(path.getParent());
            Files.write(path, data);
        } catch (IOException exception) {
            throw new UncheckedIOException(exception);
        }
    }

    @Override
    public Optional<byte[]> get(String key) {
        Path path = resolve(key);
        try {
            return Files.isRegularFile(path) ? Optional.of(Files.readAllBytes(path)) : Optional.empty();
        } catch (IOException exception) {
            throw new UncheckedIOException(exception);
        }
    }

    @Override
    public void delete(String key) {
        try {
            Files.deleteIfExists(resolve(key));
        } catch (IOException exception) {
            throw new UncheckedIOException(exception);
        }
    }
}
