package app.ekipa.api.venue;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;

/**
 * The pilot venues live in a dev-only Flyway folder. This test loads that folder into its own
 * in-memory database, so the seed is proven to apply while the shared test database stays unseeded.
 */
@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:h2:mem:ekipa-dev-seed;MODE=PostgreSQL;DB_CLOSE_DELAY=-1",
        "spring.flyway.locations=classpath:db/migration,classpath:db/dev-seed"})
@ActiveProfiles("test")
class DevVenueSeedTest {
    @Autowired private JdbcTemplate jdbcTemplate;
    @Autowired private VenueService venueService;

    @Test
    void devSeedLoadsSearchablePilotVenues() {
        assertThat(jdbcTemplate.queryForObject("SELECT COUNT(*) FROM venues", Integer.class)).isEqualTo(5);
        VenuePageResponse football = venueService.search(null, "football", "skopje", 0, 20);
        assertThat(football.items()).extracting(VenueResponse::name).containsExactly("Dev Arena Karposh");
    }

    @Test
    void seedIsOutsideTheProductionMigrationFolder() throws Exception {
        assertThat(new ClassPathResource("db/dev-seed/R__dev_pilot_venues.sql").exists()).isTrue();
        assertThat(new ClassPathResource("db/migration/R__dev_pilot_venues.sql").exists()).isFalse();
        String devConfig = new ClassPathResource("application-dev.yml").getContentAsString(
                java.nio.charset.StandardCharsets.UTF_8);
        String prodConfig = new ClassPathResource("application-prod.yml").getContentAsString(
                java.nio.charset.StandardCharsets.UTF_8);
        assertThat(devConfig).contains("classpath:db/dev-seed");
        assertThat(prodConfig).doesNotContain("dev-seed");
    }
}
