package app.ekipa.api.devseed;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Instant;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;

/**
 * The dev seed (db/dev-seed, contract section 5): verified players in three cities, open posts and open matches with
 * place and format, usable through the API with the documented dev password, and idempotent when Flyway runs again.
 * Subclasses opt in to the dev-seed folder (the test profile never loads it) and choose the database.
 */
public abstract class DevSeedTests {
    public static final String SEED_LOCATIONS =
            "spring.flyway.locations=classpath:db/migration,classpath:db/dev-seed";
    /** Documented in docs/runbooks/dev-seed-accounts.md (development only). */
    static final String DEV_PASSWORD = "Ekipa-dev-only-2026";

    @Autowired private JdbcTemplate jdbcTemplate;
    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private Flyway flyway;

    private int count(String sql) {
        Integer value = jdbcTemplate.queryForObject(sql, Integer.class);
        return value == null ? 0 : value;
    }

    @Test
    void seedsVerifiedPlayersPostsAndOpenMatchesWithPlaces() {
        assertThat(count("SELECT COUNT(*) FROM users WHERE email LIKE '%@dev.ekipa.test' AND email_verified = TRUE"))
                .isEqualTo(10); // nine players plus the development super admin
        assertThat(count("SELECT COUNT(*) FROM user_roles WHERE role_code = 'SUPER_ADMIN' AND user_id IN "
                + "(SELECT id FROM users WHERE email = 'admin_dev@dev.ekipa.test')")).isEqualTo(1);
        assertThat(count("SELECT COUNT(DISTINCT city) FROM player_profiles WHERE user_id IN "
                + "(SELECT id FROM users WHERE email LIKE '%@dev.ekipa.test')")).isEqualTo(3);
        assertThat(count("SELECT COUNT(DISTINCT locale) FROM player_profiles "
                + "WHERE username IN ('arber_tr', 'klea_tr', 'marko_sk')")).isEqualTo(3);
        assertThat(count("SELECT COUNT(*) FROM availability_posts WHERE status = 'OPEN' "
                + "AND expires_at > CURRENT_TIMESTAMP AND user_id IN "
                + "(SELECT id FROM users WHERE email LIKE '%@dev.ekipa.test')")).isEqualTo(6);
        assertThat(count("SELECT COUNT(*) FROM matches WHERE status = 'OPEN' AND start_at > CURRENT_TIMESTAMP "
                + "AND place IS NOT NULL AND format IS NOT NULL AND city IS NOT NULL")).isEqualTo(8);
    }

    @Test
    void seedAccountSignsInWithTheDevPasswordAndSeesSkopjeMatches() throws Exception {
        String login = mockMvc.perform(post("/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"marko_sk@dev.ekipa.test\",\"password\":\"" + DEV_PASSWORD + "\"}"))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        String token = objectMapper.readTree(login).get("accessToken").asText();
        String body = mockMvc.perform(get("/v1/matches")
                        .header("Authorization", "Bearer " + token)
                        .param("city", "skopje")
                        .param("from", Instant.now().toString())
                        .param("openOnly", "true"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andReturn().getResponse().getContentAsString();
        JsonNode matches = objectMapper.readTree(body);
        assertThat(matches.get(0).get("venueId").isNull()).isFalse();
        assertThat(matches.get(0).get("format").asText()).isEqualTo("5v5");
        assertThat(Instant.parse(matches.get(0).get("startAt").asText()))
                .isBefore(Instant.parse(matches.get(1).get("startAt").asText()));
    }

    @Test
    void runningTheSeedAgainChangesNothing() {
        String snapshot = """
                SELECT (SELECT COUNT(*) FROM users) || '/' || (SELECT COUNT(*) FROM player_profiles) || '/'
                    || (SELECT COUNT(*) FROM player_activities) || '/' || (SELECT COUNT(*) FROM availability_posts)
                    || '/' || (SELECT COUNT(*) FROM matches) || '/' || (SELECT COUNT(*) FROM match_participants)
                """;
        String before = jdbcTemplate.queryForObject(snapshot, String.class);
        flyway.migrate();
        flyway.migrate();
        assertThat(jdbcTemplate.queryForObject(snapshot, String.class)).isEqualTo(before);
    }
}
