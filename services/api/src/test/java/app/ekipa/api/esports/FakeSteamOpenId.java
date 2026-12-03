package app.ekipa.api.esports;

import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.URI;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CopyOnWriteArrayList;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

/**
 * A local stand-in for Steam's OpenID 2.0 provider, reached over real HTTP.
 *
 * <p>It signs positive assertions with its own key (like Steam's association) and, for
 * {@code check_authentication}, recomputes the signature over the fields listed in {@code openid.signed}:
 * only an untouched assertion gets {@code is_valid:true}. Every check_authentication request is recorded.
 */
final class FakeSteamOpenId implements AutoCloseable {
    enum Behaviour { NORMAL, HTTP_500, SLOW }

    private static final String ASSOC_HANDLE = "1234567890";
    private final byte[] key = UUID.randomUUID().toString().getBytes(StandardCharsets.UTF_8);
    private final HttpServer server;
    private final List<Map<String, String>> checks = new CopyOnWriteArrayList<>();
    private volatile Behaviour behaviour = Behaviour.NORMAL;

    FakeSteamOpenId() {
        try {
            server = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
        } catch (IOException exception) {
            throw new IllegalStateException(exception);
        }
        server.createContext("/openid/login", exchange -> {
            String body = new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
            Map<String, String> form = parseForm(body);
            checks.add(form);
            if (behaviour == Behaviour.SLOW) {
                try {
                    Thread.sleep(3_000);
                } catch (InterruptedException exception) {
                    Thread.currentThread().interrupt();
                }
            }
            int status = behaviour == Behaviour.HTTP_500 ? 500 : 200;
            boolean valid = "POST".equals(exchange.getRequestMethod())
                    && "check_authentication".equals(form.get("openid.mode"))
                    && form.containsKey("openid.sig")
                    && form.get("openid.sig").equals(sign(form));
            byte[] answer = ("ns:http://specs.openid.net/auth/2.0\nis_valid:" + valid + "\n")
                    .getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("Content-Type", "text/plain");
            try {
                exchange.sendResponseHeaders(status, answer.length);
                try (OutputStream out = exchange.getResponseBody()) {
                    out.write(answer);
                }
            } catch (IOException ignored) {
                // The client gave up (timeout test).
            }
        });
        server.start();
    }

    String endpoint() {
        return "http://127.0.0.1:" + server.getAddress().getPort() + "/openid/login";
    }

    void behave(Behaviour behaviour) {
        this.behaviour = behaviour;
    }

    List<Map<String, String>> checkAuthenticationCalls() {
        return checks;
    }

    void reset() {
        checks.clear();
        behaviour = Behaviour.NORMAL;
    }

    /** A positive assertion Steam would send to {@code returnTo} for this SteamID64, with a fresh nonce. */
    Map<String, String> positiveAssertion(String returnTo, String steamId) {
        return positiveAssertion(returnTo, steamId, nonce(Instant.now()));
    }

    Map<String, String> positiveAssertion(String returnTo, String steamId, String nonce) {
        String claimedId = "https://steamcommunity.com/openid/id/" + steamId;
        Map<String, String> fields = new LinkedHashMap<>();
        fields.put("openid.ns", "http://specs.openid.net/auth/2.0");
        fields.put("openid.mode", "id_res");
        fields.put("openid.op_endpoint", endpoint());
        fields.put("openid.claimed_id", claimedId);
        fields.put("openid.identity", claimedId);
        fields.put("openid.return_to", returnTo);
        fields.put("openid.response_nonce", nonce);
        fields.put("openid.assoc_handle", ASSOC_HANDLE);
        fields.put("openid.signed", "signed,op_endpoint,claimed_id,identity,return_to,response_nonce,assoc_handle");
        return resign(fields);
    }

    /** Signs the fields again (as a real provider would for whatever it returned). */
    Map<String, String> resign(Map<String, String> fields) {
        Map<String, String> copy = new LinkedHashMap<>(fields);
        copy.remove("openid.sig");
        copy.put("openid.sig", sign(copy));
        return copy;
    }

    static String nonce(Instant at) {
        return at.truncatedTo(ChronoUnit.SECONDS) + UUID.randomUUID().toString().substring(0, 8);
    }

    private String sign(Map<String, String> fields) {
        String signed = fields.get("openid.signed");
        if (signed == null) {
            return "";
        }
        StringBuilder data = new StringBuilder();
        for (String name : signed.split(",")) {
            String value = fields.get("openid." + name);
            data.append(name).append(':').append(value == null ? "" : value).append('\n');
        }
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(key, "HmacSHA256"));
            return Base64.getEncoder().encodeToString(mac.doFinal(data.toString().getBytes(StandardCharsets.UTF_8)));
        } catch (GeneralSecurityException exception) {
            throw new IllegalStateException(exception);
        }
    }

    static Map<String, String> parseForm(String body) {
        Map<String, String> form = new LinkedHashMap<>();
        if (body == null || body.isEmpty()) {
            return form;
        }
        for (String pair : body.split("&")) {
            int equals = pair.indexOf('=');
            String name = URLDecoder.decode(equals < 0 ? pair : pair.substring(0, equals), StandardCharsets.UTF_8);
            String value = equals < 0 ? "" : URLDecoder.decode(pair.substring(equals + 1), StandardCharsets.UTF_8);
            form.put(name, value);
        }
        return form;
    }

    /** The query parameters of a URL, decoded. */
    static Map<String, String> queryOf(String url) {
        return parseForm(URI.create(url).getRawQuery());
    }

    static List<String> names(Map<String, String> fields) {
        return new ArrayList<>(fields.keySet());
    }

    @Override
    public void close() {
        server.stop(0);
    }
}
