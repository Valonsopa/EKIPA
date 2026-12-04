package app.ekipa.api.devseed;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.charset.StandardCharsets;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.core.io.ClassPathResource;
import org.springframework.test.context.ActiveProfiles;

/** The dev seed on its own in-memory H2 database; the shared test database stays unseeded. */
@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:h2:mem:ekipa-dev-players-seed;MODE=PostgreSQL;DB_CLOSE_DELAY=-1",
        DevSeedTests.SEED_LOCATIONS})
@AutoConfigureMockMvc
@ActiveProfiles("test")
class DevSeedTest extends DevSeedTests {
    @Test
    void seedNeverRunsOutsideTheDevProfile() throws Exception {
        assertThat(new ClassPathResource("db/dev-seed/afterMigrate__dev_players_posts_matches.sql").exists())
                .isTrue();
        assertThat(new ClassPathResource("db/migration/afterMigrate__dev_players_posts_matches.sql").exists())
                .isFalse();
        String base = new ClassPathResource("application.yml").getContentAsString(StandardCharsets.UTF_8);
        String prod = new ClassPathResource("application-prod.yml").getContentAsString(StandardCharsets.UTF_8);
        String test = new ClassPathResource("application-test.yml").getContentAsString(StandardCharsets.UTF_8);
        assertThat(base).doesNotContain("dev-seed");
        assertThat(prod).doesNotContain("dev-seed");
        assertThat(test).doesNotContain("dev-seed");
    }
}
