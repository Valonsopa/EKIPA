package app.ekipa.api.esports;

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
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

/**
 * Without APP_PUBLIC_BASE_URL and APP_FACEIT_API_KEY, Steam linking and FACEIT stats say plainly that they are
 * unavailable (AC-21, AC-22), and FACEIT values are never made up.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class EsportsUnavailableByDefaultTest {
    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private JdbcTemplate jdbcTemplate;

    @Test
    void steamLinkingAndFaceitAreUnavailableWithoutConfiguration() throws Exception {
        TestApi.User user = new TestApi(mockMvc, objectMapper, jdbcTemplate).verifiedUser("esports_off");

        mockMvc.perform(get("/v1/me/steam").header("Authorization", user.bearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.available").value(false))
                .andExpect(jsonPath("$.linked").value(false));
        mockMvc.perform(post("/v1/me/steam/link").header("Authorization", user.bearer()))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.code").value("STEAM_UNAVAILABLE"));

        mockMvc.perform(get("/v1/me/faceit").header("Authorization", user.bearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("UNAVAILABLE"))
                .andExpect(jsonPath("$.reason").value("NOT_CONFIGURED"))
                .andExpect(jsonPath("$.stats").doesNotExist())
                .andExpect(jsonPath("$.fetchedAt").doesNotExist());
        mockMvc.perform(get("/v1/me/faceit")).andExpect(status().isUnauthorized());
    }
}
