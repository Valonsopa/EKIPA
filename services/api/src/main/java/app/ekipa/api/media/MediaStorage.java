package app.ekipa.api.media;

import java.util.Optional;

/** Where uploaded files live. The default implementation is "unavailable": no object store is wired in (decision D10). */
public interface MediaStorage {
    boolean isAvailable();

    void put(String key, byte[] data, String contentType);

    Optional<byte[]> get(String key);

    void delete(String key);
}
