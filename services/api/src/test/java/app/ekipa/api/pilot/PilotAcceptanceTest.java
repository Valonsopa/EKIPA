package app.ekipa.api.pilot;

import app.ekipa.api.teammatch.TeamMatchTestClock;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.ActiveProfiles;

/**
 * The pilot journey over HTTP against the server on the H2 test database; it always runs.
 * {@code PilotAcceptancePostgresTest} runs the same journey on real PostgreSQL.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
@Import(TeamMatchTestClock.class)
class PilotAcceptanceTest extends PilotAcceptanceFlowTests {
}
