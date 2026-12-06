package app.ekipa.api.story;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import app.ekipa.api.media.MediaStorage;
import app.ekipa.api.support.TestApi;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.HashMap;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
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
import org.springframework.test.web.servlet.MvcResult;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class StoryControllerTest {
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
        MemoryStorage storyMemoryStorage() {
            return new MemoryStorage();
        }
    }

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private JdbcTemplate jdbcTemplate;
    @Autowired private MemoryStorage storage;
    @Autowired private StoryService stories;

    private static byte[] png(int w, int h) throws Exception {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        ImageIO.write(new BufferedImage(w, h, BufferedImage.TYPE_INT_RGB), "png", out);
        return out.toByteArray();
    }

    private UUID postStory(TestApi.User user, String caption) throws Exception {
        MvcResult result = mockMvc.perform(post("/v1/stories").param("caption", caption).header("Authorization", user.bearer())
                        .contentType(MediaType.IMAGE_PNG).content(png(2000, 1500)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.width").value(1080))
                .andExpect(jsonPath("$.height").value(810))
                .andReturn();
        return UUID.fromString(objectMapper.readTree(result.getResponse().getContentAsString()).get("id").asText());
    }

    @Test
    void friendsSeeAPostAndItsPictureOthersDoNot() throws Exception {
        TestApi api = new TestApi(mockMvc, objectMapper, jdbcTemplate);
        TestApi.User poster = api.verifiedUser("spost");
        TestApi.User friend = api.verifiedUser("sfrnd");
        TestApi.User stranger = api.verifiedUser("sstrg");
        api.makeFriends(poster, friend);
        storage.available = true;

        UUID id = postStory(poster, "Great game");
        byte[] stored = storage.files.get("stories/" + poster.id() + "/" + id + ".jpg");
        assertThat(stored).isNotNull();
        assertThat(ImageIO.read(new ByteArrayInputStream(stored)).getWidth()).isEqualTo(1080);

        mockMvc.perform(get("/v1/stories").header("Authorization", poster.bearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].you").value(true))
                .andExpect(jsonPath("$[0].stories[0].caption").value("Great game"));

        mockMvc.perform(get("/v1/stories").header("Authorization", friend.bearer()))
                .andExpect(jsonPath("$[0].userId").value(poster.id().toString()))
                .andExpect(jsonPath("$[0].allSeen").value(false));
        mockMvc.perform(get("/v1/stories/" + id + "/image").header("Authorization", friend.bearer()))
                .andExpect(status().isOk())
                .andExpect(content().contentType(MediaType.IMAGE_JPEG));
        mockMvc.perform(post("/v1/stories/" + id + "/seen").header("Authorization", friend.bearer()))
                .andExpect(status().isNoContent());
        mockMvc.perform(post("/v1/stories/" + id + "/seen").header("Authorization", friend.bearer()))
                .andExpect(status().isNoContent());
        mockMvc.perform(get("/v1/stories").header("Authorization", friend.bearer()))
                .andExpect(jsonPath("$[0].allSeen").value(true));

        mockMvc.perform(get("/v1/stories").header("Authorization", stranger.bearer()))
                .andExpect(jsonPath("$.length()").value(0));
        mockMvc.perform(get("/v1/stories/" + id + "/image").header("Authorization", stranger.bearer()))
                .andExpect(status().isNotFound());

        // A block hides the post from a friend too.
        jdbcTemplate.update("INSERT INTO user_blocks (blocker_user_id, blocked_user_id) VALUES (?, ?)", friend.id(), poster.id());
        mockMvc.perform(get("/v1/stories/" + id + "/image").header("Authorization", friend.bearer()))
                .andExpect(status().isNotFound());

        // Only the poster may delete it; the file goes with it.
        mockMvc.perform(delete("/v1/stories/" + id).header("Authorization", stranger.bearer()))
                .andExpect(status().isNotFound());
        mockMvc.perform(delete("/v1/stories/" + id).header("Authorization", poster.bearer()))
                .andExpect(status().isNoContent());
        assertThat(storage.files).doesNotContainKey("stories/" + poster.id() + "/" + id + ".jpg");
    }

    @Test
    void aPostCanNameOnlyAMatchThePosterPlayedIn() throws Exception {
        TestApi api = new TestApi(mockMvc, objectMapper, jdbcTemplate);
        TestApi.User owner = api.verifiedUser("smown");
        TestApi.User other = api.verifiedUser("smoth");
        api.selectActivities(owner, "football");
        api.grantCreatorLicense(owner, "football");
        UUID match = api.createMatch(owner, "football", Instant.now().plusSeconds(7200));
        storage.available = true;

        MvcResult result = mockMvc.perform(post("/v1/stories?matchId=" + match).header("Authorization", owner.bearer())
                        .contentType(MediaType.IMAGE_PNG).content(png(400, 400)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.matchTitle").value("Casual game"))
                .andReturn();
        JsonNode created = objectMapper.readTree(result.getResponse().getContentAsString());
        assertThat(created.get("matchId").asText()).isEqualTo(match.toString());

        mockMvc.perform(post("/v1/stories?matchId=" + match).header("Authorization", other.bearer())
                        .contentType(MediaType.IMAGE_PNG).content(png(400, 400)))
                .andExpect(status().isBadRequest());
    }

    @Test
    void rejectsBadInputAndSaysWhenStorageIsOff() throws Exception {
        TestApi api = new TestApi(mockMvc, objectMapper, jdbcTemplate);
        TestApi.User user = api.verifiedUser("sbad");
        storage.available = true;
        mockMvc.perform(post("/v1/stories").header("Authorization", user.bearer())
                        .contentType(MediaType.IMAGE_PNG).content("not an image".getBytes()))
                .andExpect(status().isBadRequest());
        mockMvc.perform(post("/v1/stories?caption=" + "x".repeat(201)).header("Authorization", user.bearer())
                        .contentType(MediaType.IMAGE_PNG).content(png(400, 400)))
                .andExpect(status().isBadRequest());
        storage.available = false;
        mockMvc.perform(post("/v1/stories").header("Authorization", user.bearer())
                        .contentType(MediaType.IMAGE_PNG).content(png(400, 400)))
                .andExpect(status().isServiceUnavailable());
        storage.available = true;
    }

    @Test
    void expiredPostsAndTheirFilesAreRemoved() throws Exception {
        TestApi api = new TestApi(mockMvc, objectMapper, jdbcTemplate);
        TestApi.User user = api.verifiedUser("sexp");
        storage.available = true;
        UUID id = postStory(user, "");
        jdbcTemplate.update("UPDATE stories SET expires_at = ? WHERE id = ?", Timestamp.from(Instant.now().minusSeconds(60)), id);
        mockMvc.perform(get("/v1/stories").header("Authorization", user.bearer()))
                .andExpect(jsonPath("$.length()").value(0));
        assertThat(jdbcTemplate.queryForObject("SELECT COUNT(*) FROM stories WHERE id = ?", Integer.class, id)).isZero();
        assertThat(storage.files).doesNotContainKey("stories/" + user.id() + "/" + id + ".jpg");
        assertThat(stories.purgeExpired()).isZero();
    }

    @Test
    void aPostCanBeReported() throws Exception {
        TestApi api = new TestApi(mockMvc, objectMapper, jdbcTemplate);
        TestApi.User poster = api.verifiedUser("srep");
        TestApi.User friend = api.verifiedUser("srepf");
        api.makeFriends(poster, friend);
        storage.available = true;
        UUID id = postStory(poster, "");
        mockMvc.perform(post("/v1/reports").header("Authorization", friend.bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"targetType\":\"STORY\",\"targetId\":\"" + id + "\",\"reasonCode\":\"INAPPROPRIATE\"}"))
                .andExpect(status().isCreated());
    }
}
