package app.ekipa.api.media;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.nio.file.Path;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.mock.env.MockEnvironment;

class LocalFileMediaStorageTest {
    @TempDir
    Path dir;

    @Test
    void storesReadsAndDeletesInsideItsFolderOnly() {
        LocalFileMediaStorage storage = new LocalFileMediaStorage(dir.toString(), new MockEnvironment());
        storage.put("portraits/u/a.png", new byte[] {1, 2, 3}, "image/png");
        assertThat(storage.get("portraits/u/a.png")).contains(new byte[] {1, 2, 3});
        storage.delete("portraits/u/a.png");
        assertThat(storage.get("portraits/u/a.png")).isEmpty();
        assertThatThrownBy(() -> storage.put("../escape.png", new byte[] {1}, "image/png"))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void refusesTheProdProfile() {
        MockEnvironment prod = new MockEnvironment();
        prod.setActiveProfiles("prod");
        assertThatThrownBy(() -> new LocalFileMediaStorage(dir.toString(), prod)).isInstanceOf(IllegalStateException.class);
    }
}
