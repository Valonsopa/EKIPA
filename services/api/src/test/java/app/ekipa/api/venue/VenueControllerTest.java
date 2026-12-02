package app.ekipa.api.venue;

import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.containsInAnyOrder;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import app.ekipa.api.support.TestApi;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.math.BigDecimal;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class VenueControllerTest {
    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private JdbcTemplate jdbcTemplate;

    private TestApi api;
    private TestApi.User viewer;
    private String marker;
    private String alpha;
    private String beta;
    private String gamma;

    @BeforeEach
    void setUp() throws Exception {
        api = new TestApi(mockMvc, objectMapper, jdbcTemplate);
        viewer = api.verifiedUser("venue");
        marker = "vn" + UUID.randomUUID().toString().substring(0, 8);
        alpha = marker + " Alpha Arena";
        beta = marker + " Beta Hall";
        gamma = marker + " Gamma Court";
        insertVenue(alpha, "Skopje", "Main street 1", true, new BigDecimal("42.004100"), "football");
        insertVenue(beta, "Tetovo", "Hall road 2", true, null, "basketball", "football");
        insertVenue(gamma, "Skopje", "Court lane 3", true, null, "tennis");
        insertVenue(marker + " Closed Field", "Skopje", "Old road 4", false, null, "football");
    }

    @Test
    void searchesByNameAndReturnsActiveVenuesWithActivitiesAndLocation() throws Exception {
        mockMvc.perform(get("/v1/venues").param("q", marker).header("Authorization", viewer.bearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(3))
                .andExpect(jsonPath("$.hasNext").value(false))
                .andExpect(jsonPath("$.items[*].name", contains(alpha, beta, gamma)))
                .andExpect(jsonPath("$.items[0].city").value("Skopje"))
                .andExpect(jsonPath("$.items[0].address").value("Main street 1"))
                .andExpect(jsonPath("$.items[0].latitude").value(42.0041))
                .andExpect(jsonPath("$.items[0].longitude").value(21.3934))
                .andExpect(jsonPath("$.items[0].activitySlugs", contains("football")))
                .andExpect(jsonPath("$.items[1].latitude").doesNotExist())
                .andExpect(jsonPath("$.items[1].activitySlugs", contains("basketball", "football")));

        mockMvc.perform(get("/v1/venues").param("q", marker + " beta").header("Authorization", viewer.bearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[*].name", contains(beta)));

        mockMvc.perform(get("/v1/venues").param("q", "zz" + marker).header("Authorization", viewer.bearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(0))
                .andExpect(jsonPath("$.items", hasSize(0)));
    }

    @Test
    void filtersByActivityAndCaseInsensitiveCity() throws Exception {
        mockMvc.perform(get("/v1/venues").param("q", marker).param("activity", "football")
                        .header("Authorization", viewer.bearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[*].name", contains(alpha, beta)));

        mockMvc.perform(get("/v1/venues").param("q", marker).param("city", "SKOP")
                        .header("Authorization", viewer.bearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[*].name", contains(alpha, gamma)));

        mockMvc.perform(get("/v1/venues").param("q", marker).param("city", "skopje").param("activity", "tennis")
                        .header("Authorization", viewer.bearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[*].name", contains(gamma)));

        mockMvc.perform(get("/v1/venues").param("q", marker).param("city", "tetovo").param("activity", "tennis")
                        .header("Authorization", viewer.bearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items", hasSize(0)));
    }

    @Test
    void pagesAreStableAndReportWhetherMoreExist() throws Exception {
        mockMvc.perform(get("/v1/venues").param("q", marker).param("size", "2").param("page", "0")
                        .header("Authorization", viewer.bearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.page").value(0))
                .andExpect(jsonPath("$.size").value(2))
                .andExpect(jsonPath("$.totalItems").value(3))
                .andExpect(jsonPath("$.hasNext").value(true))
                .andExpect(jsonPath("$.items[*].name", contains(alpha, beta)));

        mockMvc.perform(get("/v1/venues").param("q", marker).param("size", "2").param("page", "1")
                        .header("Authorization", viewer.bearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.page").value(1))
                .andExpect(jsonPath("$.hasNext").value(false))
                .andExpect(jsonPath("$.items[*].name", contains(gamma)));

        mockMvc.perform(get("/v1/venues").param("q", marker).param("size", "2").param("page", "5")
                        .header("Authorization", viewer.bearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(3))
                .andExpect(jsonPath("$.items", hasSize(0)));
    }

    @Test
    void rejectsInvalidPagingAndQueries() throws Exception {
        for (String[] params : new String[][] {
                {"size", "0"}, {"size", "51"}, {"page", "-1"}, {"q", "a"}, {"q", "x".repeat(51)}}) {
            mockMvc.perform(get("/v1/venues").param(params[0], params[1]).header("Authorization", viewer.bearer()))
                    .andExpect(status().isBadRequest());
        }
        mockMvc.perform(get("/v1/venues").param("q", marker)).andExpect(status().isUnauthorized());
    }

    @Test
    void unifiedSearchReturnsVenuesWithTheirFilters() throws Exception {
        mockMvc.perform(get("/v1/search").param("q", marker).param("type", "VENUE")
                        .header("Authorization", viewer.bearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(3)))
                .andExpect(jsonPath("$[*].type", contains("VENUE", "VENUE", "VENUE")))
                .andExpect(jsonPath("$[*].title", containsInAnyOrder(alpha, beta, gamma)));

        mockMvc.perform(get("/v1/search").param("q", marker).param("city", "tetovo")
                        .header("Authorization", viewer.bearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].type").value("VENUE"))
                .andExpect(jsonPath("$[0].title").value(beta))
                .andExpect(jsonPath("$[0].subtitle").value("Hall road 2"))
                .andExpect(jsonPath("$[0].city").value("Tetovo"))
                .andExpect(jsonPath("$[0].activitySlugs", contains("basketball", "football")));

        mockMvc.perform(get("/v1/search").param("q", marker).param("activity", "tennis").param("type", "VENUE")
                        .header("Authorization", viewer.bearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[*].title", contains(gamma)));
    }

    private void insertVenue(
            String name, String city, String address, boolean active, BigDecimal latitude, String... activities) {
        UUID id = UUID.randomUUID();
        jdbcTemplate.update("""
                INSERT INTO venues (id, name, city, address, latitude, longitude, active)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """, id, name, city, address, latitude, latitude == null ? null : new BigDecimal("21.393400"), active);
        for (String activity : activities) {
            jdbcTemplate.update("INSERT INTO venue_activities (venue_id, activity_slug) VALUES (?, ?)", id, activity);
        }
    }
}
