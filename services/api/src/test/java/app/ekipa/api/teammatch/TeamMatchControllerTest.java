package app.ekipa.api.teammatch;

import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;

/** The team-match flow on the H2 test database. {@code TeamMatchPostgresTest} runs the same tests on PostgreSQL. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Import(TeamMatchTestClock.class)
@TestPropertySource(properties = "app.auth.access-token-minutes=" + TeamMatchFlowTests.ACCESS_TOKEN_MINUTES)
class TeamMatchControllerTest extends TeamMatchFlowTests {
}
