package app.ekipa.api.tournament;

import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;

/**
 * The parallel rating tests on H2, so they also run without Docker. Like {@code ConcurrencyH2Test} it uses its own
 * database with a longer lock wait, because many requests queue on one tournament row.
 * {@code RatingConcurrencyPostgresTest} is the real proof (AC-14, AC-15).
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@TestPropertySource(properties =
        "spring.datasource.url=jdbc:h2:mem:ekipa-concurrency;MODE=PostgreSQL;DB_CLOSE_DELAY=-1;LOCK_TIMEOUT=20000")
class RatingConcurrencyH2Test extends RatingConcurrencyTests {
}
