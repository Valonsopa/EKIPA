package app.ekipa.api.concurrency;

import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;

/**
 * The concurrency tests on H2, so they also run without Docker. H2 gets its own database with a longer lock
 * wait, because many requests queue on one row. {@code ConcurrencyPostgresTest} is the real proof (AC-02, AC-07).
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@TestPropertySource(properties =
        "spring.datasource.url=jdbc:h2:mem:ekipa-concurrency;MODE=PostgreSQL;DB_CLOSE_DELAY=-1;LOCK_TIMEOUT=20000")
class ConcurrencyH2Test extends ConcurrencyTests {
}
