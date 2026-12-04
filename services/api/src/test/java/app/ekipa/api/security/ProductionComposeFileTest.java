package app.ekipa.api.security;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.yaml.snakeyaml.Yaml;

/**
 * T08 deployment: {@code infra/docker-compose.prod.yml} runs the image from {@code services/api/Dockerfile} with every
 * setting from {@code infra/.env} (never inline), keeps the API off the host's ports behind the HTTPS proxy, and runs
 * it read-only. {@code ApiDockerImagePostgresTest} starts the image the same way when Docker is available.
 */
class ProductionComposeFileTest {
    private static final Path INFRA = Path.of("../../infra");

    @SuppressWarnings("unchecked")
    private static Map<String, Object> compose() throws IOException {
        return new Yaml().load(Files.readString(INFRA.resolve("docker-compose.prod.yml"), StandardCharsets.UTF_8));
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> service(String name) throws IOException {
        Map<String, Object> services = (Map<String, Object>) compose().get("services");
        assertThat(services).containsKey(name);
        return (Map<String, Object>) services.get(name);
    }

    @Test
    @SuppressWarnings("unchecked")
    void theApiIsBuiltFromTheMultiStageDockerfileAndConfiguredOnlyFromDotEnv() throws IOException {
        Map<String, Object> api = service("api");
        Map<String, Object> build = (Map<String, Object>) api.get("build");
        Path context = INFRA.resolve((String) build.get("context")).normalize();
        assertThat(context.resolve("Dockerfile")).exists();
        String dockerfile = Files.readString(context.resolve("Dockerfile"), StandardCharsets.UTF_8);
        assertThat(dockerfile.lines().filter(line -> line.startsWith("FROM "))).as("build and run stages").hasSize(2);
        assertThat(dockerfile).contains("USER 10001").doesNotContainIgnoringCase("password");
        assertThat(context.resolve(".dockerignore")).content().contains("target/", ".env");

        assertThat(api.get("env_file")).isEqualTo(".env");
        assertThat(api).doesNotContainKey("environment").doesNotContainKey("ports");
        assertThat(api.get("read_only")).isEqualTo(true);
        assertThat((List<String>) api.get("tmpfs")).containsExactly("/tmp");
        assertThat((String) api.get("image")).startsWith("${EKIPA_API_IMAGE");
        assertThat(((Map<String, Object>) api.get("healthcheck")).get("test").toString())
                .contains("/actuator/health");
    }

    @Test
    @SuppressWarnings("unchecked")
    void onlyTheHttpsProxyIsReachableAndItWaitsForAHealthyApi() throws IOException {
        Map<String, Object> caddy = service("caddy");
        assertThat((List<String>) caddy.get("ports")).contains("80:80", "443:443");
        assertThat(((Map<String, Object>) caddy.get("depends_on")).get("api").toString())
                .contains("service_healthy");
        assertThat(INFRA.resolve("Caddyfile")).content().contains("{$API_DOMAIN}", "reverse_proxy api:8080");
        // No database service: production uses managed PostgreSQL (DATABASE_URL).
        assertThat((Map<String, Object>) compose().get("services")).containsOnlyKeys("api", "caddy");
    }

    @Test
    void theComposeFileHoldsNoSecretValues() throws IOException {
        String text = Files.readString(INFRA.resolve("docker-compose.prod.yml"), StandardCharsets.UTF_8);
        assertThat(text).doesNotContainPattern("(?i)(PASSWORD|SECRET|TOKEN|API_KEY)\\s*[:=]");
    }
}
