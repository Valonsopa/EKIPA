package app.ekipa.api.tournament;

import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;

/** The competition flow on the H2 test database. {@code CompetitionPostgresTest} runs the same tests on PostgreSQL. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class TournamentControllerTest extends CompetitionFlowTests {
}
