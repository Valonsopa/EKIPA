package app.ekipa.api.moderation;

import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;

/** Reports, moderation and appeals on the H2 test database. {@code ModerationPostgresTest} runs them on PostgreSQL. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class ModerationControllerTest extends ModerationFlowTests {
}
