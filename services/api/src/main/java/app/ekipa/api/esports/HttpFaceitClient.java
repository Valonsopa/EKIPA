package app.ekipa.api.esports;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Optional;

/**
 * FACEIT Data API v4 client: {@code GET /players?game=cs2&game_player_id=<SteamID64>} with the server API key.
 *
 * <p>The response mapping (player_id, nickname, games.cs2.skill_level, games.cs2.faceit_elo) follows FACEIT's
 * public documentation and has not been checked against the live API from this project yet.
 */
public class HttpFaceitClient implements FaceitClient {
    private final String apiKey;
    private final String baseUrl;
    private final Duration timeout;
    private final HttpClient httpClient;
    private final ObjectMapper objectMapper;

    public HttpFaceitClient(String apiKey, String baseUrl, Duration timeout, ObjectMapper objectMapper) {
        this.apiKey = apiKey;
        this.baseUrl = baseUrl.endsWith("/") ? baseUrl.substring(0, baseUrl.length() - 1) : baseUrl;
        this.timeout = timeout;
        this.objectMapper = objectMapper;
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(timeout)
                .followRedirects(HttpClient.Redirect.NEVER)
                .build();
    }

    @Override
    public boolean isAvailable() {
        return true;
    }

    @Override
    public Optional<FaceitStats> findCs2Stats(String steamId64) throws FaceitUnavailableException {
        URI uri = URI.create(baseUrl + "/players?game=cs2&game_player_id="
                + URLEncoder.encode(steamId64, StandardCharsets.UTF_8));
        HttpRequest request = HttpRequest.newBuilder(uri)
                .timeout(timeout)
                .header("Authorization", "Bearer " + apiKey)
                .header("Accept", "application/json")
                .GET()
                .build();
        HttpResponse<String> response;
        try {
            response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
        } catch (IOException exception) {
            throw new FaceitUnavailableException("FACEIT request failed: " + exception, exception);
        } catch (InterruptedException exception) {
            Thread.currentThread().interrupt();
            throw new FaceitUnavailableException("FACEIT request interrupted", exception);
        }
        if (response.statusCode() == 404) {
            return Optional.empty();
        }
        if (response.statusCode() != 200) {
            throw new FaceitUnavailableException("FACEIT answered HTTP " + response.statusCode());
        }
        JsonNode body;
        try {
            body = objectMapper.readTree(response.body());
        } catch (JsonProcessingException exception) {
            throw new FaceitUnavailableException("FACEIT answer is not JSON", exception);
        }
        if (body == null || !body.isObject()) {
            throw new FaceitUnavailableException("FACEIT answer is not a JSON object");
        }
        JsonNode cs2 = body.path("games").path("cs2");
        if (!cs2.isObject()) {
            return Optional.empty();
        }
        Integer skillLevel = integer(cs2.get("skill_level"));
        Integer elo = integer(cs2.get("faceit_elo"));
        if (skillLevel == null && elo == null) {
            return Optional.empty();
        }
        return Optional.of(new FaceitStats(text(body.get("player_id")), text(body.get("nickname")), skillLevel, elo));
    }

    private static Integer integer(JsonNode node) {
        return node != null && node.isIntegralNumber() && node.canConvertToInt() ? node.intValue() : null;
    }

    private static String text(JsonNode node) {
        return node != null && node.isTextual() && !node.asText().isBlank() ? node.asText() : null;
    }
}
