package app.ekipa.api.postgres;

import app.ekipa.api.devseed.DevSeedTests;
import org.springframework.test.context.TestPropertySource;

/** The dev seed SQL on real PostgreSQL (the dev database engine). */
@PostgresTest
@TestPropertySource(properties = DevSeedTests.SEED_LOCATIONS)
class DevSeedPostgresTest extends DevSeedTests {
}
