package app.ekipa.api.media;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import app.ekipa.api.support.TestApi;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.util.HashMap;
import java.util.Map;
import java.util.Optional;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class PortraitControllerTest {
    static class MemoryStorage implements MediaStorage {
        final Map<String, byte[]> files = new HashMap<>();
        boolean available = true;

        public boolean isAvailable() { return available; }
        public void put(String key, byte[] data, String contentType) { files.put(key, data); }
        public Optional<byte[]> get(String key) { return Optional.ofNullable(files.get(key)); }
        public void delete(String key) { files.remove(key); }
    }

    @TestConfiguration
    static class Config {
        @Bean
        @Primary
        MemoryStorage memoryStorage() {
            return new MemoryStorage();
        }
    }

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private JdbcTemplate jdbcTemplate;
    @Autowired private MemoryStorage storage;

    private static byte[] png(int w, int h) throws Exception {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        ImageIO.write(new BufferedImage(w, h, BufferedImage.TYPE_INT_RGB), "png", out);
        return out.toByteArray();
    }

    @Test
    void uploadReplaceReadAndDelete() throws Exception {
        TestApi api = new TestApi(mockMvc, objectMapper, jdbcTemplate);
        TestApi.User user = api.verifiedUser("por");
        storage.available = true;
        mockMvc.perform(put("/v1/me/portrait").header("Authorization", user.bearer())
                        .contentType(MediaType.IMAGE_PNG).content(png(300, 300)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.width").value(300))
                .andExpect(jsonPath("$.backgroundRemoved").value(false));
        mockMvc.perform(put("/v1/me/portrait").header("Authorization", user.bearer())
                        .contentType(MediaType.IMAGE_PNG).content(png(200, 256)))
                .andExpect(status().isOk());
        assertThat(jdbcTemplate.queryForObject("SELECT COUNT(*) FROM media_assets WHERE owner_user_id = ?", Integer.class, user.id())).isEqualTo(1);
        mockMvc.perform(get("/v1/me/portrait").header("Authorization", user.bearer())).andExpect(status().isOk());
        mockMvc.perform(delete("/v1/me/portrait").header("Authorization", user.bearer())).andExpect(status().isNoContent());
        mockMvc.perform(get("/v1/me/portrait").header("Authorization", user.bearer())).andExpect(status().isNotFound());
    }

    @Test
    void othersSeeThePortraitOnlyWhenTheyMaySeeTheProfileAndLargePicturesAreStoredSmall() throws Exception {
        TestApi api = new TestApi(mockMvc, objectMapper, jdbcTemplate);
        TestApi.User owner = api.verifiedUser("pown");
        TestApi.User viewer = api.verifiedUser("pview");
        storage.available = true;
        mockMvc.perform(put("/v1/me/portrait").header("Authorization", owner.bearer())
                        .contentType(MediaType.IMAGE_PNG).content(png(2000, 1000)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.width").value(PortraitService.STORED_SIDE))
                .andExpect(jsonPath("$.height").value(PortraitService.STORED_SIDE / 2));

        jdbcTemplate.update("UPDATE player_profiles SET visibility = 'PUBLIC' WHERE user_id = ?", owner.id());
        byte[] seen = mockMvc.perform(get("/v1/players/{id}/portrait", owner.id()).header("Authorization", viewer.bearer()))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsByteArray();
        assertThat(ImageIO.read(new java.io.ByteArrayInputStream(seen)).getWidth()).isEqualTo(PortraitService.STORED_SIDE);

        jdbcTemplate.update("UPDATE player_profiles SET visibility = 'PRIVATE' WHERE user_id = ?", owner.id());
        mockMvc.perform(get("/v1/players/{id}/portrait", owner.id()).header("Authorization", viewer.bearer()))
                .andExpect(status().isNotFound());
        mockMvc.perform(get("/v1/players/{id}/portrait", owner.id()).header("Authorization", owner.bearer()))
                .andExpect(status().isOk()); // your own, whatever the visibility
        mockMvc.perform(get("/v1/players/{id}/portrait", viewer.id()).header("Authorization", owner.bearer()))
                .andExpect(status().isNotFound()); // no portrait
        mockMvc.perform(get("/v1/players/{id}/portrait", owner.id())).andExpect(status().isUnauthorized());
    }

    @Test
    void rejectsWrongTypeTinyHugeAndUnavailable() throws Exception {
        TestApi api = new TestApi(mockMvc, objectMapper, jdbcTemplate);
        TestApi.User user = api.verifiedUser("por");
        storage.available = true;
        mockMvc.perform(put("/v1/me/portrait").header("Authorization", user.bearer())
                        .contentType(MediaType.APPLICATION_OCTET_STREAM).content("not an image at all".getBytes()))
                .andExpect(status().isBadRequest());
        mockMvc.perform(put("/v1/me/portrait").header("Authorization", user.bearer())
                        .contentType(MediaType.IMAGE_PNG).content(png(32, 32)))
                .andExpect(status().isBadRequest());
        mockMvc.perform(put("/v1/me/portrait").header("Authorization", user.bearer())
                        .contentType(MediaType.IMAGE_PNG).content(new byte[PortraitService.MAX_BYTES + 1]))
                .andExpect(status().isBadRequest());
        storage.available = false;
        mockMvc.perform(put("/v1/me/portrait").header("Authorization", user.bearer())
                        .contentType(MediaType.IMAGE_PNG).content(png(300, 300)))
                .andExpect(status().isServiceUnavailable());
        storage.available = true;
        mockMvc.perform(put("/v1/me/portrait").contentType(MediaType.IMAGE_PNG).content(png(300, 300)))
                .andExpect(status().isUnauthorized());
    }
}
