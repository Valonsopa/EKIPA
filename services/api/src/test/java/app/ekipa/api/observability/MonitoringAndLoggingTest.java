package app.ekipa.api.observability;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import app.ekipa.api.support.TestApi;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.actuate.observability.AutoConfigureObservability;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * T07 monitoring: health and info are public, metrics and Prometheus are staff-only (or for the scraper token), and
 * the console log is one JSON object per line with the request id, without passwords, tokens or configured secrets.
 */
@SpringBootTest(properties = {
        "app.monitoring.metrics-token=" + MonitoringAndLoggingTest.SCRAPE_TOKEN,
        "app.faceit.api-key=" + MonitoringAndLoggingTest.FACEIT_KEY,
        "app.check-in.token-secret=" + MonitoringAndLoggingTest.CHECK_IN_SECRET,
        "spring.mail.password=" + MonitoringAndLoggingTest.SMTP_PASSWORD,
})
@AutoConfigureMockMvc
@AutoConfigureObservability(tracing = false)
@ActiveProfiles("test")
@ExtendWith(OutputCaptureExtension.class)
@Import(MonitoringAndLoggingTest.FailingController.class)
class MonitoringAndLoggingTest {
    static final String SCRAPE_TOKEN = "scrape-token-sentinel-0123456789abcdefABCDEF";
    static final String FACEIT_KEY = "faceit-key-sentinel-6f1c2b9e1d2a";
    static final String CHECK_IN_SECRET = "check-in-secret-sentinel-0123456789abcdef";
    static final String SMTP_PASSWORD = "smtp-password-sentinel-7d3e";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    private TestApi api;

    @BeforeEach
    void setUp() {
        api = new TestApi(mockMvc, objectMapper, jdbcTemplate);
    }

    @Test
    void healthAndInfoArePublicAndShowNoDetails() throws Exception {
        MvcResult health = mockMvc.perform(get("/actuator/health"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("UP"))
                .andReturn();
        JsonNode body = api.json(health);
        assertThat(body.has("components")).as("public health must not list components").isFalse();
        assertThat(body.has("details")).isFalse();

        mockMvc.perform(get("/actuator/health/liveness"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("UP"));
        mockMvc.perform(get("/actuator/health/readiness"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("UP"));
        mockMvc.perform(get("/actuator/info"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.app.name").value("ekipa-api"));
    }

    @Test
    void prometheusAndMetricsAreForStaffAndTheScraperOnly() throws Exception {
        TestApi.User player = api.verifiedUser("player");
        TestApi.User moderator = api.verifiedUser("moderator");
        api.grantRole(moderator, "MODERATOR");

        mockMvc.perform(get("/actuator/prometheus")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/actuator/prometheus").header("Authorization", "Bearer wrong-token-0123456789abcdef0123"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(get("/actuator/prometheus").header("Authorization", player.bearer()))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/actuator/metrics").header("Authorization", player.bearer()))
                .andExpect(status().isForbidden());

        String scraped = mockMvc.perform(get("/actuator/prometheus").header("Authorization", "Bearer " + SCRAPE_TOKEN))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        assertThat(scraped).contains("jvm_memory_used_bytes").contains("application=\"ekipa-api\"");

        String staffScrape = mockMvc.perform(get("/actuator/prometheus").header("Authorization", moderator.bearer()))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        assertThat(staffScrape).contains("process_uptime_seconds");

        mockMvc.perform(get("/actuator/metrics").header("Authorization", moderator.bearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.names").isArray());
        mockMvc.perform(get("/actuator/metrics/jvm.memory.used").header("Authorization", moderator.bearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.measurements[0].value").isNumber());

        // Endpoints that could reveal configuration are not exposed at all, not even to staff.
        for (String hidden : List.of("/actuator/env", "/actuator/configprops", "/actuator/heapdump", "/actuator/loggers")) {
            mockMvc.perform(get(hidden).header("Authorization", moderator.bearer())).andExpect(status().isNotFound());
        }
    }

    @Test
    void everyRequestLogsOneJsonLineWithItsRequestId(CapturedOutput output) throws Exception {
        int start = output.getOut().length();

        mockMvc.perform(get("/v1/activities").header(RequestIdFilter.HEADER, "probe-7f3a91"))
                .andExpect(status().isOk())
                .andExpect(header().string(RequestIdFilter.HEADER, "probe-7f3a91"));
        // A refused request is logged too, and gets a fresh id when the given one is not acceptable.
        MvcResult refused = mockMvc.perform(get("/v1/me/profile").header(RequestIdFilter.HEADER, "bad id\nforged"))
                .andExpect(status().isUnauthorized())
                .andReturn();
        String generated = refused.getResponse().getHeader(RequestIdFilter.HEADER);
        assertThat(generated).matches("[0-9a-f-]{36}");

        List<JsonNode> lines = jsonLines(output.getOut().substring(start));
        JsonNode first = accessLine(lines, "probe-7f3a91");
        assertThat(first.path("method").asText()).isEqualTo("GET");
        assertThat(first.path("path").asText()).isEqualTo("/v1/activities");
        assertThat(first.path("status").asInt()).isEqualTo(200);
        assertThat(first.has("durationMs")).isTrue();
        assertThat(first.path("level").asText()).isEqualTo("INFO");
        assertThat(first.has("@timestamp")).isTrue();

        JsonNode second = accessLine(lines, generated);
        assertThat(second.path("path").asText()).isEqualTo("/v1/me/profile");
        assertThat(second.path("status").asInt()).isEqualTo(401);
        assertThat(output.getOut()).doesNotContain("forged");
    }

    @Test
    void anUnhandledFailureIsLoggedAsAServerErrorWithItsRequestId(CapturedOutput output) throws Exception {
        TestApi.User user = api.verifiedUser("failure");
        int start = output.getOut().length();

        assertThrows(Exception.class, () -> mockMvc.perform(get(FailingController.PATH)
                .header("Authorization", user.bearer())
                .header(RequestIdFilter.HEADER, "failing-1234")));

        List<JsonNode> lines = jsonLines(output.getOut().substring(start));
        JsonNode access = accessLine(lines, "failing-1234");
        assertThat(access.path("status").asInt()).isEqualTo(500);
        assertThat(access.path("path").asText()).isEqualTo(FailingController.PATH);
        JsonNode error = lines.stream()
                .filter(line -> "request failed".equals(line.path("message").asText()))
                .filter(line -> "failing-1234".equals(line.path(RequestIdFilter.MDC_KEY).asText()))
                .findFirst()
                .orElseThrow(() -> new AssertionError("No error line with the request id in " + lines));
        assertThat(error.path("level").asText()).isEqualTo("ERROR");
        assertThat(error.path("stack_trace").asText()).contains("Simulated failure");
    }

    @Test
    void passwordsTokensAndSecretsNeverReachTheLog(CapturedOutput output) throws Exception {
        int start = output.getOut().length();

        // Registration, sign-in and an authenticated request: the password and both tokens cross the API.
        TestApi.User user = api.verifiedUser("secretcheck");
        mockMvc.perform(get("/v1/me/profile").header("Authorization", user.bearer())).andExpect(status().isOk());
        mockMvc.perform(get("/actuator/prometheus").header("Authorization", "Bearer " + SCRAPE_TOKEN))
                .andExpect(status().isOk());
        mockMvc.perform(get("/v1/me/profile?access_token=" + user.tokens().accessToken())
                        .header("Authorization", user.bearer()))
                .andExpect(status().isOk());

        String logged = output.getOut().substring(start) + output.getErr();
        assertThat(jsonLines(output.getOut().substring(start))).isNotEmpty();
        assertThat(logged).contains("/v1/auth/login");
        for (String secret : List.of(
                TestApi.PASSWORD,
                user.tokens().accessToken(),
                user.tokens().refreshToken(),
                SCRAPE_TOKEN,
                FACEIT_KEY,
                CHECK_IN_SECRET,
                SMTP_PASSWORD)) {
            assertThat(logged).as("log output must not contain a secret").doesNotContain(secret);
        }
        // The whole run so far, including the application start, is checked too.
        String everything = output.getAll();
        for (String secret : List.of(TestApi.PASSWORD, SCRAPE_TOKEN, FACEIT_KEY, CHECK_IN_SECRET, SMTP_PASSWORD)) {
            assertThat(everything).doesNotContain(secret);
        }
    }

    /** An endpoint that fails with an exception nothing handles, only in this test. */
    @RestController
    static class FailingController {
        static final String PATH = "/test/monitoring/failure";

        @GetMapping(PATH)
        String fail() {
            throw new IllegalStateException("Simulated failure");
        }
    }

    /** Every non-blank console line must be a JSON object: structured logs, no free text. */
    private List<JsonNode> jsonLines(String text) throws Exception {
        List<JsonNode> lines = new ArrayList<>();
        for (String line : text.split("\\R")) {
            if (line.isBlank()) {
                continue;
            }
            assertThat(line).as("console line is JSON").startsWith("{");
            JsonNode node = objectMapper.readTree(line);
            assertThat(node.isObject()).isTrue();
            lines.add(node);
        }
        return lines;
    }

    private static JsonNode accessLine(List<JsonNode> lines, String requestId) {
        return lines.stream()
                .filter(line -> "request completed".equals(line.path("message").asText()))
                .filter(line -> requestId.equals(line.path(RequestIdFilter.MDC_KEY).asText()))
                .findFirst()
                .orElseThrow(() -> new AssertionError("No access-log line with request id " + requestId + " in " + lines));
    }
}
