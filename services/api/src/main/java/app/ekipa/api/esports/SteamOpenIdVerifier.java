package app.ekipa.api.esports;

import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Map;
import java.util.StringJoiner;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Asks Steam whether a positive OpenID 2.0 assertion is genuine ({@code openid.mode=check_authentication}).
 *
 * <p>Every {@code openid.*} field of the response is sent back to the configured Steam endpoint unchanged,
 * except {@code openid.mode}. Only an exact {@code is_valid:true} line counts as success; any other answer,
 * an HTTP error or a timeout means "not verified". The claimed Steam ID is never trusted without this check.
 */
@Component
public class SteamOpenIdVerifier {
    private static final Logger log = LoggerFactory.getLogger(SteamOpenIdVerifier.class);

    private final URI endpoint;
    private final Duration timeout;
    private final HttpClient httpClient;

    public SteamOpenIdVerifier(
            @Value("${app.steam.openid-endpoint:" + SteamOpenId.STEAM_ENDPOINT + "}") String endpoint,
            @Value("${app.steam.http-timeout:PT5S}") Duration timeout) {
        this.endpoint = URI.create(endpoint);
        this.timeout = timeout;
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(timeout)
                .followRedirects(HttpClient.Redirect.NEVER)
                .build();
    }

    /** True only when Steam answers {@code is_valid:true} for exactly these {@code openid.*} fields. */
    public boolean isAuthentic(Map<String, String> openIdFields) {
        StringJoiner form = new StringJoiner("&");
        openIdFields.forEach((name, value) -> {
            if (name.startsWith("openid.") && !name.equals("openid.mode")) {
                form.add(encode(name) + "=" + encode(value));
            }
        });
        form.add(encode("openid.mode") + "=" + encode("check_authentication"));
        HttpRequest request = HttpRequest.newBuilder(endpoint)
                .timeout(timeout)
                .header("Content-Type", "application/x-www-form-urlencoded")
                .header("Accept", "text/plain")
                .POST(HttpRequest.BodyPublishers.ofString(form.toString()))
                .build();
        try {
            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() != 200) {
                log.warn("Steam check_authentication answered HTTP {}", response.statusCode());
                return false;
            }
            return response.body().lines()
                    .map(String::strip)
                    .anyMatch("is_valid:true"::equals);
        } catch (IOException exception) {
            log.warn("Steam check_authentication failed: {}", exception.toString());
            return false;
        } catch (InterruptedException exception) {
            Thread.currentThread().interrupt();
            return false;
        }
    }

    URI endpoint() {
        return endpoint;
    }

    private static String encode(String value) {
        return URLEncoder.encode(value, StandardCharsets.UTF_8);
    }
}
