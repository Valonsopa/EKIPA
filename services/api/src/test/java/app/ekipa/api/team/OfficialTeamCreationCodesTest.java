package app.ekipa.api.team;

import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.empty;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import app.ekipa.api.support.TestApi;
import com.fasterxml.jackson.databind.ObjectMapper;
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

/** Official team creation answers with a specific code for every refusal, and eligibility is checkable up front. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class OfficialTeamCreationCodesTest {
    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private JdbcTemplate jdbcTemplate;
    private TestApi api;

    @BeforeEach
    void setUp() {
        api = new TestApi(mockMvc, objectMapper, jdbcTemplate);
    }

    private ResultActions create(TestApi.User user, String activity, String name) throws Exception {
        return mockMvc.perform(post("/v1/teams")
                .header("Authorization", user.bearer())
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"activitySlug\":\"%s\",\"name\":\"%s\"}".formatted(activity, name)));
    }

    private static String uniqueName() {
        return "Team " + UUID.randomUUID().toString().substring(0, 8);
    }

    @Test
    void eachRefusalHasItsOwnCode() throws Exception {
        TestApi.User owner = api.verifiedUser("codes");
        create(owner, "football", uniqueName())
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code").value("ACTIVITY_NOT_ON_PROFILE"));

        api.selectActivities(owner, "football");
        create(owner, "football", uniqueName())
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code").value("TEAM_CREATOR_LICENCE_REQUIRED"));

        api.grantCreatorLicense(owner, "football");
        String name = uniqueName();
        create(owner, "football", name).andExpect(status().isCreated());

        TestApi.User other = api.verifiedUser("codes_other");
        api.selectActivities(other, "football");
        api.grantCreatorLicense(other, "football");
        create(other, "football", name.toUpperCase())
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("TEAM_NAME_TAKEN"));
        // The owner used up the 3 creates per hour; the other user still has two.
        create(other, "football", uniqueName()).andExpect(status().isCreated());
        create(other, "football", uniqueName())
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("TEAM_MEMBERSHIP_EXISTS"));
    }

    @Test
    void unverifiedEmailIsReported() throws Exception {
        TestApi.User owner = api.verifiedUser("unverified_team");
        api.selectActivities(owner, "football");
        api.grantCreatorLicense(owner, "football");
        jdbcTemplate.update("UPDATE users SET email_verified = FALSE WHERE id = ?", owner.id());
        create(owner, "football", uniqueName())
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code").value("EMAIL_NOT_VERIFIED"));
        mockMvc.perform(get("/v1/teams/creator-eligibility").header("Authorization", owner.bearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.eligible").value(false))
                .andExpect(jsonPath("$.reasons", contains("EMAIL_NOT_VERIFIED")));
    }

    @Test
    void fourthCreateWithinAnHourIsRateLimitedWithRetryAfter() throws Exception {
        TestApi.User owner = api.verifiedUser("team_limit");
        for (int attempt = 0; attempt < 3; attempt++) {
            create(owner, "football", uniqueName()).andExpect(status().isUnprocessableEntity());
        }
        create(owner, "football", uniqueName())
                .andExpect(status().isTooManyRequests())
                .andExpect(jsonPath("$.code").value("RATE_LIMITED"))
                .andExpect(header().exists("Retry-After"));
    }

    @Test
    void invalidRequestListsTheFields() throws Exception {
        TestApi.User owner = api.verifiedUser("team_fields");
        mockMvc.perform(post("/v1/teams")
                        .header("Authorization", owner.bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"activitySlug\":\"\",\"name\":\"ab\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.fieldErrors[?(@.field == 'name')].code").value(contains("TOO_SHORT")))
                .andExpect(jsonPath("$.fieldErrors[?(@.field == 'activitySlug')].code").value(contains("REQUIRED")));
    }

    @Test
    void eligibilityExplainsWhatIsMissing() throws Exception {
        TestApi.User user = api.verifiedUser("eligibility");
        mockMvc.perform(get("/v1/teams/creator-eligibility").header("Authorization", user.bearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.eligible").value(false))
                .andExpect(jsonPath("$.reasons", contains("NO_ACTIVITY_ON_PROFILE")))
                .andExpect(jsonPath("$.activitySlugs", empty()));

        api.selectActivities(user, "football", "basketball");
        mockMvc.perform(get("/v1/teams/creator-eligibility").header("Authorization", user.bearer()))
                .andExpect(jsonPath("$.eligible").value(false))
                .andExpect(jsonPath("$.reasons", contains("TEAM_CREATOR_LICENCE_REQUIRED")));

        api.grantCreatorLicense(user, "basketball");
        mockMvc.perform(get("/v1/teams/creator-eligibility").header("Authorization", user.bearer()))
                .andExpect(jsonPath("$.eligible").value(true))
                .andExpect(jsonPath("$.reasons", empty()))
                .andExpect(jsonPath("$.activitySlugs", contains("basketball")));
        mockMvc.perform(get("/v1/teams/creator-eligibility")
                        .param("activity", "football")
                        .header("Authorization", user.bearer()))
                .andExpect(jsonPath("$.eligible").value(false))
                .andExpect(jsonPath("$.reasons", contains("TEAM_CREATOR_LICENCE_REQUIRED")));
    }
}
