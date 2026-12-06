package app.ekipa.api.team;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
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
class TeamProfileFieldsTest {
    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private ObjectMapper objectMapper;
    @Autowired
    private JdbcTemplate jdbcTemplate;

    private TestApi.User owner(TestApi api, String prefix) throws Exception {
        TestApi.User user = api.verifiedUser(prefix);
        api.selectActivities(user, "football");
        api.grantCreatorLicense(user, "football");
        return user;
    }

    @Test
    void cityAndRecruitingAreStoredAndReturned() throws Exception {
        TestApi api = new TestApi(mockMvc, objectMapper, jdbcTemplate);
        TestApi.User user = owner(api, "tpf");
        String body = "{\"activitySlug\":\"football\",\"name\":\"Wizard FC\",\"cityId\":\"skopje\",\"recruiting\":true}";
        mockMvc.perform(post("/v1/teams").header("Authorization", user.bearer())
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.cityId").value("skopje"))
                .andExpect(jsonPath("$.recruiting").value(true));
    }

    @Test
    void defaultsAreNoCityAndNotRecruitingAndUnknownCityIsRejected() throws Exception {
        TestApi api = new TestApi(mockMvc, objectMapper, jdbcTemplate);
        TestApi.User user = owner(api, "tpg");
        mockMvc.perform(post("/v1/teams").header("Authorization", user.bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"activitySlug\":\"football\",\"name\":\"Gotham FC\",\"cityId\":\"gotham\"}"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(post("/v1/teams").header("Authorization", user.bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"activitySlug\":\"football\",\"name\":\"Plain FC\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.cityId").value((Object) null))
                .andExpect(jsonPath("$.recruiting").value(false));
    }
}
