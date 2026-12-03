package app.ekipa.api.account;

import app.ekipa.api.teammatch.TeamMatchTestClock;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.ActiveProfiles;

/** Account deletion on the H2 test database. {@code AccountDeletionPostgresTest} runs the same tests on PostgreSQL. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Import(TeamMatchTestClock.class)
class AccountDeletionControllerTest extends AccountDeletionFlowTests {
}
