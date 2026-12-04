package app.ekipa.api.pilot;

import static org.assertj.core.api.Assertions.assertThat;

import app.ekipa.api.account.AccountDeletionService;
import app.ekipa.api.support.MutableClock;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.web.server.LocalServerPort;

/**
 * T08 pilot acceptance: the main pilot journey end to end over real HTTP against the running server (embedded
 * Tomcat on a random port, the full filter chain, real JSON), as the phone app drives it: register, verify the
 * email, sign in, fill in the profile, find a player, create a match, join it, check in, report the result,
 * report a player, and delete the account.
 *
 * <p>Only two things are not done over HTTP, because no client can do them: the test clock is moved forward to
 * reach the match and the end of the deletion grace period, and the scheduled deletion job is run directly.
 * Subclasses choose the database: {@code PilotAcceptanceTest} (H2, always) and {@code PilotAcceptancePostgresTest}
 * (real PostgreSQL in Docker).
 */
public abstract class PilotAcceptanceFlowTests {
    private static final String ACTIVITY = "football";
    private static final String PASSWORD = "Pilot-password-2026!";
    private static final Duration DELETION_GRACE_PERIOD = Duration.ofDays(30);

    @LocalServerPort private int port;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private MutableClock clock;
    @Autowired private AccountDeletionService accountDeletionService;

    private final HttpClient http = HttpClient.newHttpClient();

    @BeforeEach
    void startClockNow() {
        clock.set(Instant.now().truncatedTo(ChronoUnit.SECONDS));
    }

    @AfterEach
    void resetClock() {
        clock.set(Instant.now().truncatedTo(ChronoUnit.SECONDS));
    }

    /** A pilot user as the app knows them: the address they registered with and their current access token. */
    private record Player(UUID id, String username, String email, String accessToken) {
    }

    private record Reply(int status, JsonNode body, HttpResponse<String> raw) {
    }

    @Test
    public void thePilotJourneyWorksEndToEnd() throws Exception {
        String run = UUID.randomUUID().toString().replace("-", "").substring(0, 8);

        // 1. Register and verify: two people sign up; sign-in waits for the email code.
        Player organiser = registerAndVerify("org_" + run, "Arta Organiser");
        Player teammate = registerAndVerify("mate_" + run, "Besnik Teammate");

        // 2. Profile: activities, city, bio and visibility, read back from /v1/me.
        for (Player player : List.of(organiser, teammate)) {
            expect(200, send("PUT", "/v1/me/activities", player,
                    Map.of("activitySlugs", List.of(ACTIVITY))));
            expect(200, send("PATCH", "/v1/me/profile", player, Map.of(
                    "city", "Tetovo", "bio", "Pilot player", "locale", "sq", "visibility", "PUBLIC")));
        }
        JsonNode me = expect(200, send("GET", "/v1/me", organiser, null)).body();
        assertThat(me.path("username").asText()).isEqualTo(organiser.username());
        assertThat(me.path("city").asText()).isEqualTo("Tetovo");
        assertThat(me.path("emailVerified").asBoolean()).isTrue();
        assertThat(texts(me.path("activitySlugs"))).containsExactly(ACTIVITY);

        // 3. Find a player: the organiser searches for the teammate by name within the activity.
        JsonNode found = expect(200, send("GET", "/v1/players/search?q=" + encode("mate_" + run)
                + "&activity=" + ACTIVITY, organiser, null)).body();
        assertThat(ids(found)).containsExactly(teammate.id().toString());
        assertThat(found.get(0).path("city").asText()).isEqualTo("Tetovo");

        // 4. Create a match, and the teammate finds and joins it.
        Instant startAt = clock.instant().plus(Duration.ofHours(2));
        Instant endAt = startAt.plus(Duration.ofMinutes(90));
        String title = "Pilot game " + run;
        JsonNode match = expect(201, send("POST", "/v1/matches", organiser, Map.of(
                "activitySlug", ACTIVITY, "title", title, "description", "Five-a-side, bring water",
                "startAt", startAt.toString(), "endAt", endAt.toString(), "maxPlayers", 10))).body();
        String matchId = match.path("id").asText();
        assertThat(match.path("status").asText()).isEqualTo("OPEN");
        assertThat(match.path("viewerStatus").asText()).isEqualTo("OWNER");

        JsonNode listed = expect(200, send("GET", "/v1/matches?activity=" + ACTIVITY + "&q=" + encode(title),
                teammate, null)).body();
        assertThat(ids(listed)).containsExactly(matchId);
        JsonNode joined = expect(200, send("POST", "/v1/matches/" + matchId + "/join", teammate, null)).body();
        assertThat(joined.path("viewerStatus").asText()).isEqualTo("PARTICIPANT");
        assertThat(joined.path("participantCount").asInt()).isEqualTo(2);

        // 5. Check in: not before the match starts; once it has started the organiser checks the teammate in.
        String checkIn = "/v1/matches/" + matchId + "/participants/" + teammate.id() + "/check-in";
        expect(409, send("POST", checkIn, organiser, null));
        clock.advance(Duration.ofHours(2).plusMinutes(5));
        // Access tokens last 15 minutes; after two hours the app signs in again.
        organiser = signIn(organiser);
        teammate = signIn(teammate);
        expect(204, send("POST", checkIn, organiser, null));
        JsonNode participants = expect(200, send("GET", "/v1/matches/" + matchId + "/participants", organiser,
                null)).body();
        JsonNode checkedIn = byField(participants, "userId", teammate.id().toString());
        assertThat(checkedIn.path("checkedInAt").isNull()).isFalse();

        // 6. Report: the organiser records the result once the match is over; then the teammate reports a player.
        expect(409, send("POST", "/v1/matches/" + matchId + "/result", organiser,
                Map.of("resultText", "Too early")));
        clock.advance(Duration.ofMinutes(90));
        organiser = signIn(organiser);
        teammate = signIn(teammate);
        expect(201, send("POST", "/v1/matches/" + matchId + "/result", organiser,
                Map.of("resultText", "5 - 3 for the bibs")));
        JsonNode result = expect(200, send("GET", "/v1/matches/" + matchId + "/result", teammate, null)).body();
        assertThat(result.path("resultText").asText()).isEqualTo("5 - 3 for the bibs");

        JsonNode report = expect(201, send("POST", "/v1/reports", teammate, Map.of(
                "targetType", "USER", "targetId", organiser.id().toString(), "reasonCode", "HARASSMENT",
                "details", "Shouted at players after the game"))).body();
        assertThat(report.path("status").asText()).isEqualTo("OPEN");
        JsonNode myModeration = expect(200, send("GET", "/v1/me/moderation", teammate, null)).body();
        assertThat(myModeration.toString()).contains(report.path("id").asText());

        // 7. Delete the account: confirmed with the password, carried out after the grace period.
        expect(403, send("POST", "/v1/me/account-deletion", teammate, Map.of("password", "Not-my-password-1")));
        JsonNode deletion = expect(202, send("POST", "/v1/me/account-deletion", teammate,
                Map.of("password", PASSWORD))).body();
        assertThat(deletion.path("status").asText()).isEqualTo("PENDING");
        assertThat(Instant.parse(deletion.path("scheduledFor").asText()))
                .isEqualTo(clock.instant().plus(DELETION_GRACE_PERIOD));

        clock.advance(DELETION_GRACE_PERIOD.plusHours(1));
        assertThat(accountDeletionService.processDueDeletions()).isGreaterThanOrEqualTo(1);

        // The deleted person can no longer sign in, and nobody can find them; the match history stays.
        expect(401, post("/v1/auth/login", Map.of("email", teammate.email(), "password", PASSWORD)));
        organiser = signIn(organiser);
        assertThat(expect(200, send("GET", "/v1/players/search?q=" + encode("mate_" + run), organiser, null))
                .body()).isEmpty();
        JsonNode afterDeletion = expect(200, send("GET", "/v1/matches/" + matchId + "/participants", organiser,
                null)).body();
        assertThat(afterDeletion).hasSize(2);
        assertThat(afterDeletion.toString()).doesNotContain(teammate.username());
        assertThat(expect(200, send("GET", "/v1/matches/" + matchId + "/result", organiser, null)).body()
                .path("resultText").asText()).isEqualTo("5 - 3 for the bibs");
    }

    // ---- The app's calls ---------------------------------------------------------------------------------------

    private Player registerAndVerify(String username, String displayName) throws Exception {
        String email = username + "@pilot.example.test";
        JsonNode registration = expect(201, post("/v1/auth/register", Map.of(
                "email", email, "password", PASSWORD, "username", username, "displayName", displayName,
                "locale", "sq", "ageConfirmed", true))).body();
        assertThat(registration.path("verificationRequired").asBoolean()).isTrue();

        // Not verified yet: no session.
        expect(403, post("/v1/auth/login", Map.of("email", email, "password", PASSWORD)));
        // The test profile's mail adapter hands the emailed code back instead of sending it.
        String code = registration.path("debugVerificationCode").asText();
        expect(400, post("/v1/auth/verify-email", Map.of("email", email, "code", wrongCode(code))));
        expect(200, post("/v1/auth/verify-email", Map.of("email", email, "code", code)));

        Player player = new Player(UUID.fromString(registration.path("userId").asText()), username, email, null);
        return signIn(player);
    }

    private Player signIn(Player player) throws Exception {
        JsonNode tokens = expect(200, post("/v1/auth/login",
                Map.of("email", player.email(), "password", PASSWORD))).body();
        assertThat(tokens.path("refreshToken").asText()).isNotBlank();
        return new Player(player.id(), player.username(), player.email(), tokens.path("accessToken").asText());
    }

    private static String wrongCode(String code) {
        return code.equals("000000") ? "111111" : "000000";
    }

    private Reply post(String path, Object body) throws Exception {
        return send("POST", path, null, body);
    }

    private Reply send(String method, String path, Player player, Object body) throws Exception {
        HttpRequest.Builder request = HttpRequest.newBuilder(URI.create("http://localhost:" + port + path))
                .timeout(Duration.ofSeconds(30))
                .header("Accept", "application/json");
        if (player != null) {
            request.header("Authorization", "Bearer " + player.accessToken());
        }
        if (body == null) {
            request.method(method, HttpRequest.BodyPublishers.noBody());
        } else {
            request.header("Content-Type", "application/json")
                    .method(method, HttpRequest.BodyPublishers.ofString(objectMapper.writeValueAsString(body)));
        }
        HttpResponse<String> response = http.send(request.build(), HttpResponse.BodyHandlers.ofString());
        JsonNode json = response.body().isBlank() ? null : objectMapper.readTree(response.body());
        return new Reply(response.statusCode(), json, response);
    }

    private static Reply expect(int status, Reply reply) {
        assertThat(reply.status())
                .as("%s %s answered %s", reply.raw().request().method(), reply.raw().request().uri(),
                        reply.raw().body())
                .isEqualTo(status);
        return reply;
    }

    private static String encode(String value) {
        return URLEncoder.encode(value, StandardCharsets.UTF_8);
    }

    private static List<String> texts(JsonNode array) {
        List<String> values = new ArrayList<>();
        array.forEach(item -> values.add(item.asText()));
        return values;
    }

    private static List<String> ids(JsonNode array) {
        List<String> values = new ArrayList<>();
        array.forEach(item -> values.add(item.path("id").asText()));
        return values;
    }

    private static JsonNode byField(JsonNode array, String field, String value) {
        for (JsonNode item : array) {
            if (value.equals(item.path(field).asText())) {
                return item;
            }
        }
        throw new AssertionError("no item with " + field + "=" + value + " in " + array);
    }
}
