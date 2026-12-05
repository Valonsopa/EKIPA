package app.ekipa.api.security;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;

/** T08 CORS: with APP_CORS_ALLOWED_ORIGINS set, exactly those origins may call the API from a browser. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("prod")
@TestPropertySource(properties = {
        "DATABASE_URL=jdbc:h2:mem:ekipa-prod-cors;MODE=PostgreSQL;DB_CLOSE_DELAY=-1",
        "DATABASE_USERNAME=sa",
        "DATABASE_PASSWORD=prod-cors-test-database-password",
        "APP_CORS_ALLOWED_ORIGINS=https://admin.ekipa.test, https://web.ekipa.test"
})
class CorsAllowedOriginsTest {
    @Autowired private MockMvc mockMvc;

    @Test
    void allowedOriginsGetCorsHeadersWithoutCredentials() throws Exception {
        mockMvc.perform(options("/v1/me")
                        .header("Origin", "https://admin.ekipa.test")
                        .header("Access-Control-Request-Method", "GET")
                        .header("Access-Control-Request-Headers", "Authorization"))
                .andExpect(status().isOk())
                .andExpect(header().string("Access-Control-Allow-Origin", "https://admin.ekipa.test"))
                .andExpect(header().string("Access-Control-Allow-Methods", containsString("GET")))
                .andExpect(header().string("Access-Control-Allow-Headers", containsString("Authorization")))
                .andExpect(header().doesNotExist("Access-Control-Allow-Credentials"));
        mockMvc.perform(get("/v1/me").header("Origin", "https://web.ekipa.test"))
                .andExpect(status().isUnauthorized())
                .andExpect(header().string("Access-Control-Allow-Origin", "https://web.ekipa.test"))
                .andExpect(header().string("Access-Control-Expose-Headers", containsString("Retry-After")));
    }

    @Test
    void lookalikeAndPlainHttpOriginsAreRefused() throws Exception {
        for (String origin : new String[] {
                "https://admin.ekipa.test.attacker.example", "http://admin.ekipa.test", "https://attacker.example"}) {
            mockMvc.perform(options("/v1/me")
                            .header("Origin", origin)
                            .header("Access-Control-Request-Method", "GET"))
                    .andExpect(status().isForbidden())
                    .andExpect(header().doesNotExist("Access-Control-Allow-Origin"));
        }
    }

    @Test
    void aWildcardOrPlainHttpOriginIsRejectedAtStartUp() {
        SecurityConfiguration configuration = new SecurityConfiguration();
        assertThatThrownBy(() -> configuration.corsConfigurationSource("*"))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("APP_CORS_ALLOWED_ORIGINS");
        assertThatThrownBy(() -> configuration.corsConfigurationSource("https://ok.ekipa.test,http://admin.ekipa.test"))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("http://admin.ekipa.test");
    }

    @Test
    void onlyExactOriginsAreAccepted() {
        SecurityConfiguration configuration = new SecurityConfiguration();
        for (String bad : new String[] {
                "http://localhost.attacker.example", "http://localhost@attacker.example", "https://ok.test/path",
                "https://ok.test?x=1", "https://", "https://ok.test:abc", "ftp://ok.test", "https://*.ok.test"}) {
            assertThatThrownBy(() -> configuration.corsConfigurationSource(bad))
                    .as(bad)
                    .isInstanceOf(IllegalStateException.class);
        }
        configuration.corsConfigurationSource("https://admin.ekipa.test,https://admin.ekipa.test:8443,"
                + "http://localhost,http://localhost:3000");
    }
}
