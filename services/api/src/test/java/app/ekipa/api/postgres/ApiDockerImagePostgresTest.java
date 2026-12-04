package app.ekipa.api.postgres;

import static org.assertj.core.api.Assertions.assertThat;

import com.github.dockerjava.api.DockerClient;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.Statement;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.Map;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.junit.jupiter.api.extension.ExtendWith;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.containers.Network;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.containers.startupcheck.StartupCheckStrategy;
import org.testcontainers.containers.wait.strategy.Wait;
import org.testcontainers.images.builder.ImageFromDockerfile;

/**
 * T08 deployment: builds the production image from {@code services/api/Dockerfile} and runs it the way
 * {@code infra/docker-compose.prod.yml} does (production profile, settings from {@code infra/.env.example} with the
 * placeholders filled in, read-only file system, non-root user) against real PostgreSQL, until
 * {@code /actuator/health} answers UP. It also checks that Flyway migrated the database on start-up and that the
 * image refuses to start with a default secret.
 *
 * <p>Like the other {@code *PostgresTest} classes it needs Docker: without it the test is skipped (and fails when
 * {@code EKIPA_REQUIRE_POSTGRES_TESTS=true}, as in CI). The first run downloads the Maven and JRE base images and the
 * dependencies inside the build; later runs reuse Docker's layer cache ({@value #IMAGE_NAME} is kept).
 */
@Tag("postgres")
@ExtendWith(DockerAvailableCondition.class)
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class ApiDockerImagePostgresTest {
    static final String IMAGE_NAME = "ekipa-api:image-test";
    private static final Path DOCKERFILE = Path.of("Dockerfile").toAbsolutePath();
    private static final Path ENV_TEMPLATE = Path.of("../../infra/.env.example");
    private static final String DB_NAME = "ekipa";
    private static final String DB_USER = "ekipa_app";
    /** A test-only password; production refuses anything shorter than 16 characters or well known. */
    private static final String DB_PASSWORD = "image-test-db-password-2026";
    private static final Duration API_START_TIMEOUT = Duration.ofMinutes(4);

    private Network network;
    private PostgreSQLContainer<?> database;
    private ImageFromDockerfile image;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();

    @BeforeAll
    void startDatabaseAndDescribeImage() {
        network = Network.newNetwork();
        database = new PostgreSQLContainer<>(PostgresTestcontainer.IMAGE)
                .withNetwork(network)
                .withNetworkAliases("db")
                .withDatabaseName(DB_NAME)
                .withUsername(DB_USER)
                .withPassword(DB_PASSWORD);
        database.start();
        // withDockerfile: the build context is services/api and .dockerignore applies (no target/, no tests).
        image = new ImageFromDockerfile(IMAGE_NAME, false).withDockerfile(DOCKERFILE);
    }

    @AfterAll
    void stopDatabase() {
        if (database != null) {
            database.stop();
        }
        if (network != null) {
            network.close();
        }
    }

    /** infra/.env.example as an operator fills it in, pointing at the test database. */
    private static Map<String, String> productionEnvironment() throws IOException {
        Map<String, String> environment = new LinkedHashMap<>();
        for (String line : Files.readAllLines(ENV_TEMPLATE, StandardCharsets.UTF_8)) {
            String trimmed = line.trim();
            if (trimmed.isEmpty() || trimmed.startsWith("#")) {
                continue;
            }
            int equals = trimmed.indexOf('=');
            environment.put(trimmed.substring(0, equals), trimmed.substring(equals + 1));
        }
        environment.put("API_DOMAIN", "api.ekipa.test");
        environment.put("APP_PUBLIC_BASE_URL", "https://api.ekipa.test");
        environment.put("DATABASE_URL", "jdbc:postgresql://db:5432/" + DB_NAME);
        environment.put("DATABASE_USERNAME", DB_USER);
        environment.put("DATABASE_PASSWORD", DB_PASSWORD);
        environment.put("APP_CHECKIN_TOKEN_SECRET", "image-test-check-in-secret-0123456789abcdef");
        assertThat(environment.values()).as("every CHANGE_ME of the template is filled in")
                .noneMatch(value -> value.contains("CHANGE_ME"));
        return environment;
    }

    /** The API container as docker-compose.prod.yml runs it: read-only root, writable /tmp only. */
    private GenericContainer<?> apiContainer(Map<String, String> environment) {
        return new GenericContainer<>(image)
                .withNetwork(network)
                .withEnv(environment)
                .withTmpFs(Map.of("/tmp", "rw"))
                .withCreateContainerCmdModifier(command -> command.getHostConfig().withReadonlyRootfs(true));
    }

    @Test
    void theImageStartsOnPostgresMigratesTheDatabaseAndReportsHealthy() throws Exception {
        try (GenericContainer<?> api = apiContainer(productionEnvironment())
                .withExposedPorts(8080)
                .waitingFor(Wait.forHttp("/actuator/health").forStatusCode(200).withStartupTimeout(API_START_TIMEOUT))) {
            api.start();
            String baseUrl = "http://" + api.getHost() + ":" + api.getMappedPort(8080);

            HttpResponse<String> health = get(baseUrl + "/actuator/health");
            assertThat(health.statusCode()).isEqualTo(200);
            assertThat(health.body()).contains("\"status\":\"UP\"");
            // Production security headers are on, and protected endpoints need a session.
            assertThat(health.headers().firstValue("Content-Security-Policy")).hasValueSatisfying(
                    csp -> assertThat(csp).contains("default-src 'none'"));
            assertThat(get(baseUrl + "/v1/me").statusCode()).isEqualTo(401);
            // A database-backed public endpoint works: the activity catalog comes from the migrations.
            HttpResponse<String> activities = get(baseUrl + "/v1/activities?locale=en");
            assertThat(activities.statusCode()).isEqualTo(200);
            assertThat(activities.body()).contains("football");

            // The server runs as the unprivileged user of the image, not root.
            assertThat(api.execInContainer("id", "-u").getStdout().trim()).isEqualTo("10001");
            // Logs are JSON lines (logstash format) and never contain the database password.
            assertThat(api.getLogs()).contains("\"level\"").doesNotContain(DB_PASSWORD);
        }

        // Flyway ran on start-up: every migration up to the newest (V28, the rate-limit counters) is applied.
        try (Connection connection = DriverManager.getConnection(database.getJdbcUrl(), DB_USER, DB_PASSWORD);
                Statement statement = connection.createStatement();
                ResultSet result = statement.executeQuery(
                        "SELECT COUNT(*) FILTER (WHERE NOT success), MAX(CAST(version AS INTEGER)) "
                                + "FROM flyway_schema_history WHERE version IS NOT NULL")) {
            assertThat(result.next()).isTrue();
            assertThat(result.getInt(1)).as("failed migrations").isZero();
            assertThat(result.getInt(2)).as("newest migration").isGreaterThanOrEqualTo(28);
        }
    }

    @Test
    void theImageRefusesToStartWithADefaultDatabasePassword() throws Exception {
        Map<String, String> environment = productionEnvironment();
        environment.put("DATABASE_PASSWORD", "ekipa");
        try (GenericContainer<?> api = apiContainer(environment).withStartupCheckStrategy(new UntilExited()
                .withTimeout(API_START_TIMEOUT))) {
            api.start();
            Long exitCode = api.getCurrentContainerInfo().getState().getExitCodeLong();
            assertThat(exitCode).as("exit code").isNotNull().isNotZero();
            assertThat(api.getLogs())
                    .contains("Production start refused")
                    .contains("DATABASE_PASSWORD is a default or placeholder value.")
                    .doesNotContain("Started EkipaApiApplication");
        }
    }

    private HttpResponse<String> get(String url) throws IOException, InterruptedException {
        return http.send(HttpRequest.newBuilder(URI.create(url)).timeout(Duration.ofSeconds(20)).GET().build(),
                HttpResponse.BodyHandlers.ofString());
    }

    /** Waits until the container has stopped, whatever its exit code, so the test can read the code and logs. */
    private static final class UntilExited extends StartupCheckStrategy {
        @Override
        public StartupStatus checkStartupState(DockerClient dockerClient, String containerId) {
            return Boolean.TRUE.equals(getCurrentState(dockerClient, containerId).getRunning())
                    ? StartupStatus.NOT_YET_KNOWN
                    : StartupStatus.SUCCESSFUL;
        }
    }
}
