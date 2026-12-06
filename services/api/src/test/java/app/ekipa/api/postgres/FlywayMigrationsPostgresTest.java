package app.ekipa.api.postgres;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.util.Arrays;
import java.util.List;
import java.util.Objects;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.io.Resource;
import org.springframework.core.io.support.PathMatchingResourcePatternResolver;
import org.springframework.jdbc.core.JdbcTemplate;

/** Every Flyway migration applies cleanly on real PostgreSQL, not only on H2. */
@PostgresTest
class FlywayMigrationsPostgresTest {
    private static final Pattern VERSIONED = Pattern.compile("V(\\d+)__.+\\.sql");

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Test
    void runsOnPostgresql() {
        String product = jdbcTemplate.queryForObject("SELECT version()", String.class);
        assertThat(product).startsWith("PostgreSQL");
    }

    @Test
    void appliesEveryVersionedMigrationSuccessfully() throws IOException {
        Resource[] files = new PathMatchingResourcePatternResolver()
                .getResources("classpath:db/migration/V*__*.sql");
        List<Integer> expected = Arrays.stream(files)
                .map(Resource::getFilename)
                .filter(Objects::nonNull)
                .map(VERSIONED::matcher)
                .filter(Matcher::matches)
                .map(matcher -> Integer.parseInt(matcher.group(1)))
                .sorted()
                .toList();
        assertThat(expected).isNotEmpty();

        List<Integer> applied = jdbcTemplate.queryForList("""
                SELECT CAST(version AS INTEGER) FROM flyway_schema_history
                WHERE success AND version IS NOT NULL
                ORDER BY installed_rank
                """, Integer.class);
        assertThat(applied).containsExactlyElementsOf(expected);
        Integer failed = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM flyway_schema_history WHERE NOT success", Integer.class);
        assertThat(failed).isZero();
    }

    @Test
    void geographicCatalogIsSeededAndProfilesCanReferenceIt() {
        Integer launch = jdbcTemplate.queryForObject("SELECT COUNT(*) FROM countries WHERE launch", Integer.class);
        assertThat(launch).isEqualTo(3);
        Integer pilotCities = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM cities WHERE id IN ('tirana', 'prishtina', 'skopje')", Integer.class);
        assertThat(pilotCities).isEqualTo(3);
        Integer legacyUnmatched = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM player_profiles WHERE city IS NOT NULL AND city_id IS NULL "
                        + "AND LOWER(TRIM(city)) IN ('tirana', 'prishtina', 'skopje')", Integer.class);
        assertThat(legacyUnmatched).isZero();
    }
}
