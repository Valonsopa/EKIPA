package app.ekipa.api.media;

import java.util.Optional;

/** Cut-out of the person from a photo. Without a provider the original stays and the app shows it as uploaded. */
public interface BackgroundRemover {
    boolean isAvailable();

    /** The PNG with a transparent background, or empty when the provider could not process the image. */
    Optional<byte[]> remove(byte[] png);
}
