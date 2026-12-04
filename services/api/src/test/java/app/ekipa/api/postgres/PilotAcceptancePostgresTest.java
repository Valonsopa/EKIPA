package app.ekipa.api.postgres;

import app.ekipa.api.pilot.PilotAcceptanceFlowTests;
import app.ekipa.api.teammatch.TeamMatchTestClock;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.ActiveProfiles;

/**
 * The pilot journey (T08) over HTTP against the server on real PostgreSQL. It lists the parts of {@link PostgresTest}
 * itself because it needs a real server port ({@code RANDOM_PORT}) instead of MockMvc.
 */
@Tag("postgres")
@ExtendWith(DockerAvailableCondition.class)
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
@Import({PostgresTestcontainer.class, TeamMatchTestClock.class})
class PilotAcceptancePostgresTest extends PilotAcceptanceFlowTests {
}
