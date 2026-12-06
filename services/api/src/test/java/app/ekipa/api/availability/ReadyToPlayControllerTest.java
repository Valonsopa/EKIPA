package app.ekipa.api.availability;

import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import static org.assertj.core.api.Assertions.assertThat;

import app.ekipa.api.support.MutableClock;
import app.ekipa.api.support.TestApi;
import app.ekipa.api.teammatch.TeamMatchTestClock;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Import(TeamMatchTestClock.class)
class ReadyToPlayControllerTest {
    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private JdbcTemplate jdbcTemplate;
    @Autowired private MutableClock clock;

    @BeforeEach
    void resetClock() {
        clock.set(Instant.now().truncatedTo(ChronoUnit.SECONDS));
    }

    private TestApi.User playerWithSport(TestApi api) throws Exception {
        TestApi.User user = api.verifiedUser("rdy");
        api.selectActivities(user, "football");
        return user;
    }

    @Test
    void toggleIsIdempotentExpiresAndNeverDuplicates() throws Exception {
        TestApi api = new TestApi(mockMvc, objectMapper, jdbcTemplate);
        TestApi.User user = playerWithSport(api);
        mockMvc.perform(get("/v1/availability/ready").header("Authorization", user.bearer()))
                .andExpect(jsonPath("$.active").value(false))
                .andExpect(jsonPath("$.defaultDurationMinutes").value(120));

        mockMvc.perform(put("/v1/availability/ready").header("Authorization", user.bearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.active").value(true))
                .andExpect(jsonPath("$.activitySlug").value("football"));
        // Switching on again (a double tap, a second device) keeps the same single session.
        mockMvc.perform(put("/v1/availability/ready").header("Authorization", user.bearer())
                .contentType(MediaType.APPLICATION_JSON).content("{\"durationMinutes\":480}"))
                .andExpect(jsonPath("$.active").value(true));
        assertThat(jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM availability_posts WHERE user_id = ? AND quick_session = TRUE AND status = 'OPEN'",
                Integer.class, user.id())).isEqualTo(1);

        // The server switches it off by itself.
        clock.advance(Duration.ofHours(3));
        user = api.login(user); // the short-lived access token expired with the clock
        mockMvc.perform(get("/v1/availability/ready").header("Authorization", user.bearer()))
                .andExpect(jsonPath("$.active").value(false));

        // Manual off is idempotent too.
        mockMvc.perform(put("/v1/availability/ready").header("Authorization", user.bearer())).andExpect(jsonPath("$.active").value(true));
        mockMvc.perform(delete("/v1/availability/ready").header("Authorization", user.bearer())).andExpect(jsonPath("$.active").value(false));
        mockMvc.perform(delete("/v1/availability/ready").header("Authorization", user.bearer())).andExpect(status().isOk());
    }

    @Test
    void rejectsUnknownDurationsAndPlayersWithoutASport() throws Exception {
        TestApi api = new TestApi(mockMvc, objectMapper, jdbcTemplate);
        TestApi.User user = playerWithSport(api);
        mockMvc.perform(put("/v1/availability/ready").header("Authorization", user.bearer())
                .contentType(MediaType.APPLICATION_JSON).content("{\"durationMinutes\":5}")).andExpect(status().isBadRequest());
        TestApi.User noSport = api.verifiedUser("nosp");
        mockMvc.perform(put("/v1/availability/ready").header("Authorization", noSport.bearer())).andExpect(status().isUnprocessableEntity());
        mockMvc.perform(get("/v1/availability/ready")).andExpect(status().isUnauthorized());
    }

    @Test
    void onlyFriendsSeeWhoIsReadyAndBlocksHideThem() throws Exception {
        TestApi api = new TestApi(mockMvc, objectMapper, jdbcTemplate);
        TestApi.User ready = playerWithSport(api);
        TestApi.User friend = api.verifiedUser("frd");
        TestApi.User stranger = api.verifiedUser("stg");
        api.makeFriends(ready, friend);
        mockMvc.perform(put("/v1/availability/ready").header("Authorization", ready.bearer())).andExpect(status().isOk());

        mockMvc.perform(get("/v1/availability/ready/friends").header("Authorization", friend.bearer()))
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].userId").value(ready.id().toString()));
        mockMvc.perform(get("/v1/availability/ready/friends").header("Authorization", stranger.bearer()))
                .andExpect(jsonPath("$", hasSize(0)));

        mockMvc.perform(post("/v1/blocks").header("Authorization", friend.bearer()).contentType(MediaType.APPLICATION_JSON)
                .content("{\"userId\":\"" + ready.id() + "\"}")).andExpect(status().is2xxSuccessful());
        mockMvc.perform(get("/v1/availability/ready/friends").header("Authorization", friend.bearer()))
                .andExpect(jsonPath("$", hasSize(0)));
        UUID unused = ready.id();
        assertThat(unused).isNotNull();
    }
}
