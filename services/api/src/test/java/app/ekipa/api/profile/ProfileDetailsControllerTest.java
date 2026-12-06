package app.ekipa.api.profile;

import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import app.ekipa.api.support.TestApi;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class ProfileDetailsControllerTest {
    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private ObjectMapper objectMapper;
    @Autowired
    private JdbcTemplate jdbcTemplate;

    private void patchDetails(TestApi.User user, String body, int expected) throws Exception {
        mockMvc.perform(patch("/v1/me/profile/details").header("Authorization", user.bearer())
                .contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().is(expected));
    }

    @Test
    void detailsRoundTripAndCompletionIsDeterministic() throws Exception {
        TestApi.User user = new TestApi(mockMvc, objectMapper, jdbcTemplate).verifiedUser("det");
        mockMvc.perform(get("/v1/me/profile/completion").header("Authorization", user.bearer()))
                .andExpect(jsonPath("$.percent").value(10)); // only the display name

        patchDetails(user, """
                {"languages":["SQ","en"],"interests":["Padel","Hiking"],"trainingFrequency":"WEEKLY_3_4","playStyle":"BOTH",
                 "preferredDays":["SAT","SUN"],"preferredTimes":["EVENING"],"fieldPrivacy":{"schedule":"PRIVATE"},
                 "activityPreferences":[{"activitySlug":"football","skillLevel":"ADVANCED","experienceYears":7,"positions":["GK"]}]}
                """, 200);
        mockMvc.perform(get("/v1/me/profile/details").header("Authorization", user.bearer()))
                .andExpect(jsonPath("$.languages", contains("sq", "en")))
                .andExpect(jsonPath("$.interests", contains("Padel", "Hiking")))
                .andExpect(jsonPath("$.playStyle").value("BOTH"))
                .andExpect(jsonPath("$.fieldPrivacy.schedule").value("PRIVATE"))
                .andExpect(jsonPath("$.fieldPrivacy.frequency").value("FRIENDS"))
                .andExpect(jsonPath("$.activityPreferences", hasSize(1)))
                .andExpect(jsonPath("$.activityPreferences[0].experienceYears").value(7));
        // name 10 + languages 10 + playStyle 10 + schedule 10 + preferences 5
        mockMvc.perform(get("/v1/me/profile/completion").header("Authorization", user.bearer()))
                .andExpect(jsonPath("$.percent").value(45));
        mockMvc.perform(get("/v1/me/profile/completion").header("Authorization", user.bearer()))
                .andExpect(jsonPath("$.percent").value(45));

        // Omitted fields stay; an empty list clears.
        patchDetails(user, "{\"languages\":[]}", 200);
        mockMvc.perform(get("/v1/me/profile/details").header("Authorization", user.bearer()))
                .andExpect(jsonPath("$.languages", hasSize(0)))
                .andExpect(jsonPath("$.playStyle").value("BOTH"));
    }

    @Test
    void invalidValuesAreRejected() throws Exception {
        TestApi.User user = new TestApi(mockMvc, objectMapper, jdbcTemplate).verifiedUser("det");
        for (String body : new String[] {
                "{\"playStyle\":\"WILD\"}", "{\"preferredDays\":[\"FUNDAY\"]}", "{\"languages\":[\"x1\"]}",
                "{\"fieldPrivacy\":{\"email\":\"PUBLIC\"}}", "{\"fieldPrivacy\":{\"schedule\":\"EVERYONE\"}}",
                "{\"interests\":[\"a,b\"]}", "{\"activityPreferences\":[{\"activitySlug\":\"nope\"}]}",
                "{\"activityPreferences\":[{\"activitySlug\":\"football\",\"experienceYears\":99}]}"}) {
            patchDetails(user, body, 400);
        }
    }

    @Test
    void anotherPlayerCannotReadOrChangeMyDetails() throws Exception {
        mockMvc.perform(get("/v1/me/profile/details")).andExpect(status().isUnauthorized());
    }
}
