package app.ekipa.api.match;

import static org.hamcrest.Matchers.contains;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import app.ekipa.api.support.TestApi;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

/** Matches carry city, place, venue and format; the list filters by city, time and open state (contract §3). */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class MatchPlaceAndFiltersTest {
    private static final UUID VENUE = UUID.fromString("00000000-0000-4000-8000-0000000fa001");

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private JdbcTemplate jdbcTemplate;
    private TestApi api;

    @BeforeEach
    void setUp() {
        api = new TestApi(mockMvc, objectMapper, jdbcTemplate);
        jdbcTemplate.update("""
                INSERT INTO venues (id, name, city, address)
                SELECT ?, 'Filter Test Arena', 'Testgrad', 'Sample street 9'
                WHERE NOT EXISTS (SELECT 1 FROM venues WHERE id = ?)
                """, VENUE, VENUE);
    }

    private ResultActions create(TestApi.User owner, String extraFields, Instant startAt) throws Exception {
        return mockMvc.perform(post("/v1/matches")
                .header("Authorization", owner.bearer())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"activitySlug":"football","title":"Place test","startAt":"%s","endAt":"%s",
                         "maxPlayers":10%s}
                        """.formatted(startAt, startAt.plus(Duration.ofMinutes(90)), extraFields)));
    }

    @Test
    void createStoresPlaceAndFormatAndVenueFillsCityAndPlace() throws Exception {
        TestApi.User owner = api.verifiedUser("place");
        api.selectActivities(owner, "football");
        create(owner, ",\"city\":\"Tirana\",\"place\":\"Fusha Kombinat\",\"format\":\"5v5\"",
                Instant.now().plus(Duration.ofHours(2)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.city").value("Tirana"))
                .andExpect(jsonPath("$.place").value("Fusha Kombinat"))
                .andExpect(jsonPath("$.format").value("5v5"))
                .andExpect(jsonPath("$.venueId").doesNotExist());

        TestApi.User other = api.verifiedUser("venue");
        api.selectActivities(other, "football");
        create(other, ",\"venueId\":\"" + VENUE + "\",\"format\":\"7v7\"", Instant.now().plus(Duration.ofHours(5)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.venueId").value(VENUE.toString()))
                .andExpect(jsonPath("$.city").value("Testgrad"))
                .andExpect(jsonPath("$.place").value("Filter Test Arena"));

        create(other, ",\"venueId\":\"" + UUID.randomUUID() + "\"", Instant.now().plus(Duration.ofHours(9)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.fieldErrors[0].field").value("venueId"));
    }

    @Test
    void invalidPlaceFieldsAndStartTimesHaveCodes() throws Exception {
        TestApi.User owner = api.verifiedUser("place_rules");
        api.selectActivities(owner, "football");
        create(owner, ",\"format\":\"five\",\"city\":\"T\"", Instant.now().plus(Duration.ofHours(2)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.fieldErrors[?(@.field == 'format')].code").value(contains("INVALID_FORMAT")))
                .andExpect(jsonPath("$.fieldErrors[?(@.field == 'city')].code").value(contains("TOO_SHORT")));
        create(owner, "", Instant.now().plus(Duration.ofMinutes(5)))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code").value("MATCH_START_TOO_SOON"));
        create(owner, "", Instant.now().plus(Duration.ofDays(31)))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code").value("MATCH_START_TOO_FAR"));
        create(owner, "", Instant.now().plus(Duration.ofDays(29)))
                .andExpect(status().isCreated());
        create(owner, "", Instant.now().plus(Duration.ofDays(29)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("MATCH_TIME_CONFLICT"));

        TestApi.User noSport = api.verifiedUser("no_sport");
        create(noSport, "", Instant.now().plus(Duration.ofHours(2)))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code").value("ACTIVITY_NOT_ON_PROFILE"));
    }

    @Test
    void listFiltersByCityTimeAndOpenStateOrderedByStart() throws Exception {
        String city = "City" + UUID.randomUUID().toString().substring(0, 6);
        Instant now = Instant.now();
        TestApi.User late = api.verifiedUser("late");
        TestApi.User early = api.verifiedUser("early");
        TestApi.User full = api.verifiedUser("full");
        TestApi.User tomorrow = api.verifiedUser("tomorrow");
        TestApi.User viewer = api.verifiedUser("viewer");
        for (TestApi.User user : new TestApi.User[] {late, early, full, tomorrow, viewer}) {
            api.selectActivities(user, "football");
        }
        String cityField = ",\"city\":\"" + city + "\"";
        UUID lateId = UUID.fromString(api.json(create(late, cityField, now.plus(Duration.ofHours(6)))
                .andReturn()).get("id").asText());
        UUID earlyId = UUID.fromString(api.json(create(early, cityField.toUpperCase().replace("\"CITY\"", "\"city\""),
                now.plus(Duration.ofHours(2))).andReturn()).get("id").asText());
        UUID fullId = UUID.fromString(api.json(create(full, cityField, now.plus(Duration.ofHours(4))).andReturn())
                .get("id").asText());
        jdbcTemplate.update("UPDATE matches SET status = 'FULL' WHERE id = ?", fullId);
        UUID tomorrowId = UUID.fromString(api.json(create(tomorrow, cityField, now.plus(Duration.ofHours(30)))
                .andReturn()).get("id").asText());

        mockMvc.perform(get("/v1/matches").header("Authorization", viewer.bearer()).param("city", city))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[*].id").value(contains(earlyId.toString(), fullId.toString(),
                        lateId.toString(), tomorrowId.toString())));
        mockMvc.perform(get("/v1/matches").header("Authorization", viewer.bearer())
                        .param("city", city.toLowerCase())
                        .param("from", now.toString())
                        .param("to", now.plus(Duration.ofHours(24)).toString())
                        .param("openOnly", "true"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[*].id").value(contains(earlyId.toString(), lateId.toString())));
        mockMvc.perform(get("/v1/matches").header("Authorization", viewer.bearer())
                        .param("from", now.plus(Duration.ofHours(5)).toString())
                        .param("to", now.toString()))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("to"));
        mockMvc.perform(get("/v1/matches").header("Authorization", viewer.bearer()).param("from", "yesterday"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.fieldErrors[0].field").value("from"));
    }
}
