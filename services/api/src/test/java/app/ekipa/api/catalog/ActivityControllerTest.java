package app.ekipa.api.catalog;

import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class ActivityControllerTest {
    @Autowired
    private MockMvc mockMvc;

    @Test
    void listsLocalizedActivitiesAndFormats() throws Exception {
        mockMvc.perform(get("/v1/activities").param("locale", "mk"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(7)))
                .andExpect(jsonPath("$[0].slug").value("football"))
                .andExpect(jsonPath("$[0].name").value("Фудбал"))
                .andExpect(jsonPath("$[0].pilot").value(true))
                .andExpect(jsonPath("$[0].formats", hasSize(4)));
    }

    @Test
    void returnsActivityBySlug() throws Exception {
        mockMvc.perform(get("/v1/activities/counter-strike-2").param("locale", "en"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Counter-Strike 2"))
                .andExpect(jsonPath("$.formats[0].code").value("5v5"))
                .andExpect(jsonPath("$.pilot").value(true));
    }

    @Test
    void rejectsUnsupportedLocale() throws Exception {
        mockMvc.perform(get("/v1/activities").param("locale", "fr"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void returnsNotFoundForUnknownActivity() throws Exception {
        mockMvc.perform(get("/v1/activities/quidditch"))
                .andExpect(status().isNotFound());
    }
}
