package app.ekipa.api.profile;

import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.not;
import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import app.ekipa.api.support.TestApi;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.UUID;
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
class PublicProfileControllerTest {
    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private ObjectMapper objectMapper;
    @Autowired
    private JdbcTemplate jdbcTemplate;

    private void patchAs(TestApi.User user, String path, String body) throws Exception {
        mockMvc.perform(patch(path).header("Authorization", user.bearer()).contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isOk());
    }

    private org.springframework.test.web.servlet.ResultActions view(TestApi.User viewer, UUID target) throws Exception {
        return mockMvc.perform(get("/v1/players/" + target).header("Authorization", viewer.bearer()));
    }

    @Test
    void visibilityMatrixAndFieldPrivacy() throws Exception {
        TestApi api = new TestApi(mockMvc, objectMapper, jdbcTemplate);
        TestApi.User owner = api.verifiedUser("own");
        TestApi.User stranger = api.verifiedUser("str");
        TestApi.User friend = api.verifiedUser("fri");
        api.makeFriends(owner, friend);
        patchAs(owner, "/v1/me/profile", "{\"bio\":\"Hello\",\"countryCode\":\"MK\",\"cityId\":\"ohrid\",\"showFlag\":false}");
        patchAs(owner, "/v1/me/profile/details",
                "{\"languages\":[\"sq\"],\"preferredDays\":[\"SAT\"],\"playStyle\":\"CASUAL\",\"playFrequency\":\"DAILY\"}");

        // Public profile: strangers see public fields, never the friends-only schedule or frequency, no flag, no private data.
        view(stranger, owner.id()).andExpect(status().isOk())
                .andExpect(jsonPath("$.relationship").value("NONE"))
                .andExpect(jsonPath("$.bio").value("Hello"))
                .andExpect(jsonPath("$.countryCode").doesNotExist())
                .andExpect(jsonPath("$.details.languages[0]").value("sq"))
                .andExpect(jsonPath("$.details.preferredDays", hasSize(0)))
                .andExpect(jsonPath("$.details.playFrequency").doesNotExist())
                .andExpect(content().string(not(containsString("email"))))
                .andExpect(content().string(not(containsString("dateOfBirth"))));
        // Friends see the schedule.
        view(friend, owner.id()).andExpect(jsonPath("$.relationship").value("FRIENDS"))
                .andExpect(jsonPath("$.details.preferredDays[0]").value("SAT"))
                .andExpect(jsonPath("$.details.playFrequency").value("DAILY"));
        // The owner sees everything including the privacy settings; the flag appears once chosen.
        view(owner, owner.id()).andExpect(jsonPath("$.relationship").value("SELF"))
                .andExpect(jsonPath("$.details.fieldPrivacy.schedule").value("FRIENDS"));
        patchAs(owner, "/v1/me/profile", "{\"showFlag\":true}");
        view(stranger, owner.id()).andExpect(jsonPath("$.countryCode").value("MK"));

        // Friends-only profile hides from strangers (404, same as missing); private hides from everyone else.
        patchAs(owner, "/v1/me/profile", "{\"visibility\":\"FRIENDS\"}");
        view(stranger, owner.id()).andExpect(status().isNotFound());
        view(friend, owner.id()).andExpect(status().isOk());
        patchAs(owner, "/v1/me/profile", "{\"visibility\":\"PRIVATE\"}");
        view(friend, owner.id()).andExpect(status().isNotFound());
        view(owner, owner.id()).andExpect(status().isOk());
    }

    @Test
    void blockedAndUnknownProfilesLookAbsentAndRelationshipStatesAreReported() throws Exception {
        TestApi api = new TestApi(mockMvc, objectMapper, jdbcTemplate);
        TestApi.User a = api.verifiedUser("pa");
        TestApi.User b = api.verifiedUser("pb");
        view(a, UUID.randomUUID()).andExpect(status().isNotFound());
        mockMvc.perform(get("/v1/players/" + b.id())).andExpect(status().isUnauthorized());

        mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post("/v1/friends/requests")
                .header("Authorization", a.bearer()).contentType(MediaType.APPLICATION_JSON)
                .content("{\"userId\":\"" + b.id() + "\"}")).andExpect(status().is2xxSuccessful());
        view(a, b.id()).andExpect(jsonPath("$.relationship").value("REQUEST_SENT"));
        view(b, a.id()).andExpect(jsonPath("$.relationship").value("REQUEST_RECEIVED"));

        mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post("/v1/blocks")
                .header("Authorization", b.bearer()).contentType(MediaType.APPLICATION_JSON)
                .content("{\"userId\":\"" + a.id() + "\"}")).andExpect(status().is2xxSuccessful());
        view(a, b.id()).andExpect(status().isNotFound());
        view(b, a.id()).andExpect(status().isNotFound());
    }
}
