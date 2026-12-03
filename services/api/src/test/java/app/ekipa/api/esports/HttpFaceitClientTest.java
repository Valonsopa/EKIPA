package app.ekipa.api.esports;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.CopyOnWriteArrayList;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/** AC-22: the FACEIT HTTP client against a local fake FACEIT server, reached over real HTTP. */
class HttpFaceitClientTest {
    private static final String STEAM_ID = "76561197960287930";

    private HttpServer server;
    private volatile int status;
    private volatile String body;
    private volatile long delayMillis;
    private final List<String> requests = new CopyOnWriteArrayList<>();
    private final List<String> authorizations = new CopyOnWriteArrayList<>();
    private HttpFaceitClient client;

    @BeforeEach
    void start() throws IOException {
        server = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
        server.createContext("/data/v4/players", exchange -> {
            requests.add(exchange.getRequestURI().toString());
            authorizations.add(exchange.getRequestHeaders().getFirst("Authorization"));
            if (delayMillis > 0) {
                try {
                    Thread.sleep(delayMillis);
                } catch (InterruptedException exception) {
                    Thread.currentThread().interrupt();
                }
            }
            byte[] answer = body.getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("Content-Type", "application/json");
            try {
                exchange.sendResponseHeaders(status, answer.length == 0 ? -1 : answer.length);
                if (answer.length > 0) {
                    try (OutputStream out = exchange.getResponseBody()) {
                        out.write(answer);
                    }
                }
            } catch (IOException ignored) {
                // The client gave up (timeout test).
            }
            exchange.close();
        });
        server.start();
        client = new HttpFaceitClient("test-key-not-secret",
                "http://127.0.0.1:" + server.getAddress().getPort() + "/data/v4/",
                Duration.ofMillis(500), new ObjectMapper());
    }

    @AfterEach
    void stop() {
        server.stop(0);
    }

    private void answer(int status, String body) {
        this.status = status;
        this.body = body;
    }

    @Test
    void readsCs2StatsForTheSteamAccountWithTheServerKey() throws Exception {
        answer(200, """
                {"player_id":"p-1","nickname":"besa","games":{"cs2":{"skill_level":7,"faceit_elo":1650,
                 "game_player_id":"76561197960287930"}}}
                """);
        assertThat(client.isAvailable()).isTrue();
        assertThat(client.findCs2Stats(STEAM_ID)).contains(new FaceitStats("p-1", "besa", 7, 1650));
        assertThat(requests).containsExactly("/data/v4/players?game=cs2&game_player_id=" + STEAM_ID);
        assertThat(authorizations).containsExactly("Bearer test-key-not-secret");
    }

    @Test
    void missingFieldsStayEmptyAndAreNeverFilledIn() throws Exception {
        answer(200, """
                {"player_id":"p-2","games":{"cs2":{"faceit_elo":1200}}}
                """);
        Optional<FaceitStats> stats = client.findCs2Stats(STEAM_ID);
        assertThat(stats).contains(new FaceitStats("p-2", null, null, 1200));

        answer(200, """
                {"player_id":"p-3","nickname":"arta","games":{"cs2":{"skill_level":"7","faceit_elo":null}}}
                """);
        assertThat(client.findCs2Stats(STEAM_ID)).isEmpty();
    }

    @Test
    void noPlayerOrNoCs2DataMeansNoData() throws Exception {
        answer(404, "{\"errors\":[{\"message\":\"not found\"}]}");
        assertThat(client.findCs2Stats(STEAM_ID)).isEmpty();

        answer(200, "{\"player_id\":\"p-4\",\"nickname\":\"dota_only\",\"games\":{\"dota2\":{\"skill_level\":3}}}");
        assertThat(client.findCs2Stats(STEAM_ID)).isEmpty();

        answer(200, "{\"player_id\":\"p-5\",\"games\":{}}");
        assertThat(client.findCs2Stats(STEAM_ID)).isEmpty();
    }

    @Test
    void providerFailuresAreReportedAsUnavailable() {
        answer(500, "{}");
        assertThatThrownBy(() -> client.findCs2Stats(STEAM_ID)).isInstanceOf(FaceitUnavailableException.class);

        answer(401, "{}");
        assertThatThrownBy(() -> client.findCs2Stats(STEAM_ID)).isInstanceOf(FaceitUnavailableException.class);

        answer(429, "{}");
        assertThatThrownBy(() -> client.findCs2Stats(STEAM_ID)).isInstanceOf(FaceitUnavailableException.class);

        answer(200, "<html>maintenance</html>");
        assertThatThrownBy(() -> client.findCs2Stats(STEAM_ID)).isInstanceOf(FaceitUnavailableException.class);

        answer(200, "[]");
        assertThatThrownBy(() -> client.findCs2Stats(STEAM_ID)).isInstanceOf(FaceitUnavailableException.class);
    }

    @Test
    void aSlowProviderTimesOut() {
        answer(200, "{\"player_id\":\"p-6\",\"games\":{\"cs2\":{\"skill_level\":5,\"faceit_elo\":1000}}}");
        delayMillis = 2_000;
        long started = System.nanoTime();
        assertThatThrownBy(() -> client.findCs2Stats(STEAM_ID)).isInstanceOf(FaceitUnavailableException.class);
        assertThat(Duration.ofNanos(System.nanoTime() - started)).isLessThan(Duration.ofMillis(1_800));
    }

    @Test
    void anUnreachableProviderIsUnavailable() {
        HttpFaceitClient nowhere = new HttpFaceitClient("k", "http://127.0.0.1:1/data/v4",
                Duration.ofMillis(500), new ObjectMapper());
        assertThatThrownBy(() -> nowhere.findCs2Stats(STEAM_ID)).isInstanceOf(FaceitUnavailableException.class);
    }
}
