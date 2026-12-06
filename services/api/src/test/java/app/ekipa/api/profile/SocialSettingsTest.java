package app.ekipa.api.profile;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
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
class SocialSettingsTest {
    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private JdbcTemplate jdbcTemplate;

    @Test
    void closedProfilesRefuseNewRequestsButStillAnswerReceivedOnes() throws Exception {
        TestApi api = new TestApi(mockMvc, objectMapper, jdbcTemplate);
        TestApi.User alice = api.verifiedUser("ssa");
        TestApi.User bob = api.verifiedUser("ssb");
        TestApi.User carol = api.verifiedUser("ssc");
        mockMvc.perform(get("/v1/me/social-settings").header("Authorization", bob.bearer()))
                .andExpect(jsonPath("$.friendRequestsOpen").value(true));
        // Bob already received a request from Carol, then closes his profile.
        mockMvc.perform(post("/v1/friends/requests").header("Authorization", carol.bearer())
                .contentType(MediaType.APPLICATION_JSON).content("{\"userId\":\"" + bob.id() + "\"}")).andExpect(status().is2xxSuccessful());
        mockMvc.perform(put("/v1/me/social-settings").header("Authorization", bob.bearer())
                        .contentType(MediaType.APPLICATION_JSON).content("{\"friendRequestsOpen\":false}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.friendRequestsOpen").value(false));
        mockMvc.perform(post("/v1/friends/requests").header("Authorization", alice.bearer())
                        .contentType(MediaType.APPLICATION_JSON).content("{\"userId\":\"" + bob.id() + "\"}"))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("FRIEND_REQUESTS_CLOSED"));
        // Bob may still send, and may accept Carol's earlier request.
        mockMvc.perform(post("/v1/friends/{id}/accept", carol.id()).header("Authorization", bob.bearer()))
                .andExpect(status().is2xxSuccessful());
        mockMvc.perform(put("/v1/me/social-settings").header("Authorization", bob.bearer())
                .contentType(MediaType.APPLICATION_JSON).content("{}")).andExpect(status().isBadRequest());
    }
}
