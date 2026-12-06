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
    /** SQL migrations, and Java ones (db.migration.V40__..., used where H2 and PostgreSQL need different SQL). */
    private static final Pattern VERSIONED = Pattern.compile("V(\\d+)__.+\\.(sql|class)");

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Test
    void runsOnPostgresql() {
        String product = jdbcTemplate.queryForObject("SELECT version()", String.class);
        assertThat(product).startsWith("PostgreSQL");
    }

    @Test
    void appliesEveryVersionedMigrationSuccessfully() throws IOException {
        PathMatchingResourcePatternResolver resolver = new PathMatchingResourcePatternResolver();
        List<Resource> files = new java.util.ArrayList<>(Arrays.asList(resolver.getResources("classpath:db/migration/V*__*.sql")));
        files.addAll(Arrays.asList(resolver.getResources("classpath:db/migration/V*__*.class")));
        List<Integer> expected = files.stream()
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
    void messageReportsAreAllowedAndKeepEvidence() {
        Integer check = jdbcTemplate.queryForObject("""
                SELECT COUNT(*) FROM pg_constraint
                WHERE conname = 'moderation_reports_target_type_check' AND pg_get_constraintdef(oid) LIKE '%MESSAGE%'
                  AND pg_get_constraintdef(oid) LIKE '%STORY%'
                """, Integer.class);
        assertThat(check).isEqualTo(1);
        Integer stories = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM information_schema.tables WHERE table_name IN ('stories', 'story_views')", Integer.class);
        assertThat(stories).isEqualTo(2);
        Integer column = jdbcTemplate.queryForObject("""
                SELECT COUNT(*) FROM information_schema.columns
                WHERE table_name = 'moderation_reports' AND column_name = 'evidence'
                """, Integer.class);
        assertThat(column).isEqualTo(1);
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
