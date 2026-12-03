package app.ekipa.api.esports;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import app.ekipa.api.support.TestApi;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;

/** AC-22 end to end: GET /v1/me/faceit with a configured key against a local fake FACEIT server. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class FaceitEndpointTest {
    private static volatile int answerStatus = 200;
    private static volatile String answerBody = "{}";
    private static final HttpServer FACEIT = startFaceit();

    private static HttpServer startFaceit() {
        try {
            HttpServer server = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
            server.createContext("/data/v4/players", exchange -> {
                byte[] body = answerBody.getBytes(StandardCharsets.UTF_8);
                exchange.getResponseHeaders().add("Content-Type", "application/json");
                exchange.sendResponseHeaders(answerStatus, body.length);
                try (OutputStream out = exchange.getResponseBody()) {
                    out.write(body);
                }
            });
            server.start();
            return server;
        } catch (IOException exception) {
            throw new IllegalStateException(exception);
        }
    }

    @DynamicPropertySource
    static void faceit(DynamicPropertyRegistry registry) {
        registry.add("app.faceit.api-key", () -> "test-key-not-secret");
        registry.add("app.faceit.base-url", () -> "http://127.0.0.1:" + FACEIT.getAddress().getPort() + "/data/v4");
        // No caching, so each request below reaches the fake server.
        registry.add("app.faceit.cache-ttl", () -> "PT0S");
        registry.add("app.faceit.stale-max-age", () -> "PT0S");
    }

    @AfterAll
    static void stop() {
        FACEIT.stop(0);
    }

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private JdbcTemplate jdbcTemplate;

    @Test
    void reportsRealStatsOrAnExplicitUnavailableState() throws Exception {
        TestApi.User user = new TestApi(mockMvc, objectMapper, jdbcTemplate).verifiedUser("faceit_api");

        mockMvc.perform(get("/v1/me/faceit").header("Authorization", user.bearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("UNAVAILABLE"))
                .andExpect(jsonPath("$.reason").value("STEAM_NOT_LINKED"))
                .andExpect(jsonPath("$.stats").doesNotExist());

        jdbcTemplate.update("INSERT INTO steam_accounts (user_id, steam_id, linked_at) VALUES (?, ?, CURRENT_TIMESTAMP)",
                user.id(), "76561197960287931");

        answerStatus = 200;
        answerBody = "{\"player_id\":\"p-1\",\"nickname\":\"besa\",\"games\":{\"cs2\":{\"skill_level\":7,\"faceit_elo\":1650}}}";
        mockMvc.perform(get("/v1/me/faceit").header("Authorization", user.bearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("AVAILABLE"))
                .andExpect(jsonPath("$.stats.nickname").value("besa"))
                .andExpect(jsonPath("$.stats.skillLevel").value(7))
                .andExpect(jsonPath("$.stats.elo").value(1650))
                .andExpect(jsonPath("$.fetchedAt").isNotEmpty());

        answerBody = "{\"player_id\":\"p-1\",\"nickname\":\"besa\",\"games\":{\"cs2\":{\"skill_level\":7}}}";
        mockMvc.perform(get("/v1/me/faceit").header("Authorization", user.bearer()))
                .andExpect(jsonPath("$.status").value("AVAILABLE"))
                .andExpect(jsonPath("$.stats.skillLevel").value(7))
                .andExpect(jsonPath("$.stats.elo").doesNotExist());

        answerStatus = 404;
        answerBody = "{}";
        mockMvc.perform(get("/v1/me/faceit").header("Authorization", user.bearer()))
                .andExpect(jsonPath("$.status").value("UNAVAILABLE"))
                .andExpect(jsonPath("$.reason").value("NO_DATA"))
                .andExpect(jsonPath("$.stats").doesNotExist());

        answerStatus = 503;
        mockMvc.perform(get("/v1/me/faceit").header("Authorization", user.bearer()))
                .andExpect(jsonPath("$.status").value("UNAVAILABLE"))
                .andExpect(jsonPath("$.reason").value("PROVIDER_ERROR"))
                .andExpect(jsonPath("$.stats").doesNotExist());
    }
}
