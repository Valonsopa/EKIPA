package app.ekipa.api.postgres;

import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.context.annotation.Bean;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.utility.DockerImageName;

/**
 * Real PostgreSQL for the {@code *PostgresTest} classes. Spring starts the container once per
 * cached application context and points the data source (and so Flyway) at it, replacing the
 * H2 data source of the {@code test} profile. Docker must be running; these tests fail, not skip,
 * without it. The image matches {@code infra/docker-compose.yml}.
 */
@TestConfiguration(proxyBeanMethods = false)
public class PostgresTestcontainer {
    static final DockerImageName IMAGE = DockerImageName.parse("postgres:16");

    @Bean
    @ServiceConnection
    PostgreSQLContainer<?> postgresContainer() {
        return new PostgreSQLContainer<>(IMAGE);
    }
}
