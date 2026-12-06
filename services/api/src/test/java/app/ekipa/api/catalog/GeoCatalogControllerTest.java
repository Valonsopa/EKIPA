package app.ekipa.api.catalog;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.not;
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
class GeoCatalogControllerTest {
    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private GeoCatalogService catalog;

    @Test
    void countriesAreSortedLaunchFirstAndNamedInTheRequestedLanguage() throws Exception {
        mockMvc.perform(get("/v1/countries").param("locale", "sq"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].launch").value(true))
                .andExpect(jsonPath("$[?(@.code=='MK')].name").value(hasItem("Maqedonia e Veriut")));
        mockMvc.perform(get("/v1/countries").param("locale", "mk"))
                .andExpect(jsonPath("$[?(@.code=='XK')].name").value(hasItem("Косово")));
        mockMvc.perform(get("/v1/countries"))
                .andExpect(jsonPath("$[?(@.code=='AL')].name").value(hasItem("Albania")));
        mockMvc.perform(get("/v1/countries").param("locale", "de")).andExpect(status().isBadRequest());
    }

    @Test
    void citiesOfACountryFilterByAnyNameOrAliasAndAreLocalised() throws Exception {
        mockMvc.perform(get("/v1/countries/MK/cities").param("locale", "sq").param("query", "shkup"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].id").value("skopje"))
                .andExpect(jsonPath("$[0].name").value("Shkup"))
                .andExpect(jsonPath("$[0].nameEn").value("Skopje"));
        mockMvc.perform(get("/v1/countries/xk/cities").param("query", "Приштина"))
                .andExpect(jsonPath("$[0].id").value("prishtina"));
        mockMvc.perform(get("/v1/countries/AL/cities").param("query", "pristina"))
                .andExpect(jsonPath("$", hasSize(0)));
        mockMvc.perform(get("/v1/countries/MK/cities").param("locale", "mk"))
                .andExpect(jsonPath("$[?(@.id=='ohrid')].name").value(hasItem("Охрид")));
        mockMvc.perform(get("/v1/countries/ZZ/cities")).andExpect(status().isNotFound());
        mockMvc.perform(get("/v1/cities/skopje").param("locale", "mk"))
                .andExpect(jsonPath("$.name").value("Скопје"))
                .andExpect(jsonPath("$.countryCode").value("MK"));
        mockMvc.perform(get("/v1/cities/nowhere")).andExpect(status().isNotFound());
    }

    @Test
    void searchTextIsNotAPatternAndLimitIsBounded() throws Exception {
        mockMvc.perform(get("/v1/countries/MK/cities").param("query", "%")).andExpect(jsonPath("$", hasSize(0)));
        mockMvc.perform(get("/v1/countries/MK/cities").param("query", "_")).andExpect(jsonPath("$", hasSize(0)));
        mockMvc.perform(get("/v1/countries/MK/cities").param("limit", "2")).andExpect(jsonPath("$", hasSize(2)));
        assertThat(catalog.cities("MK", "", "en", 100000)).hasSizeLessThanOrEqualTo(GeoCatalogService.MAX_LIMIT);
    }

    @Test
    void legacyCitySpellingsInAnyLanguageResolveToTheSameCatalogCity() {
        for (String spelling : new String[] {"Tirana", "Tiranë", "TIRANE", "Тирана"}) {
            assertThat(catalog.resolve(spelling)).hasValueSatisfying(city -> assertThat(city.id()).isEqualTo("tirana"));
        }
        for (String spelling : new String[] {"Prishtina", "Prishtinë", "Pristina", "Приштина", " priština "}) {
            assertThat(catalog.resolve(spelling)).hasValueSatisfying(city -> assertThat(city.id()).isEqualTo("prishtina"));
        }
        for (String spelling : new String[] {"Skopje", "Shkup", "Shkupi", "Скопје"}) {
            assertThat(catalog.resolve(spelling)).hasValueSatisfying(city -> assertThat(city.id()).isEqualTo("skopje"));
        }
        assertThat(catalog.resolve("Gotham")).isEmpty();
        assertThat(catalog.resolve("  ")).isEmpty();
    }

    @Test
    void everyCityBelongsToAKnownCountryAndLaunchCountriesHaveCities() {
        Integer orphans = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM cities c WHERE NOT EXISTS (SELECT 1 FROM countries k WHERE k.code = c.country_code)",
                Integer.class);
        assertThat(orphans).isZero();
        for (String launch : new String[] {"AL", "XK", "MK"}) {
            assertThat(catalog.cities(launch, "", "en", 100)).hasSizeGreaterThanOrEqualTo(10);
        }
    }

    @Test
    void profileCityAndCountryUseTheCatalogWithoutLosingTheTypedText() throws Exception {
        TestApi api = new TestApi(mockMvc, objectMapper, jdbcTemplate);
        TestApi.User user = api.verifiedUser("geo");

        // A catalog city sets the country and the canonical English name.
        mockMvc.perform(patch("/v1/me/profile").header("Authorization", user.bearer())
                        .contentType(MediaType.APPLICATION_JSON).content("{\"cityId\":\"ohrid\",\"showFlag\":true}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.cityId").value("ohrid"))
                .andExpect(jsonPath("$.countryCode").value("MK"))
                .andExpect(jsonPath("$.city").value("Ohrid"))
                .andExpect(jsonPath("$.showFlag").value(true));

        // The old phone sends free text: it is kept as typed and still gets the ids.
        mockMvc.perform(patch("/v1/me/profile").header("Authorization", user.bearer())
                        .contentType(MediaType.APPLICATION_JSON).content("{\"city\":\"Shkup\"}"))
                .andExpect(jsonPath("$.city").value("Shkup"))
                .andExpect(jsonPath("$.cityId").value("skopje"))
                .andExpect(jsonPath("$.countryCode").value("MK"));

        // A place nobody listed is a custom locality: no city id, the country is untouched.
        mockMvc.perform(patch("/v1/me/profile").header("Authorization", user.bearer())
                        .contentType(MediaType.APPLICATION_JSON).content("{\"city\":\"Radoliste\"}"))
                .andExpect(jsonPath("$.city").value("Radoliste"))
                .andExpect(jsonPath("$.cityId").value((Object) null))
                .andExpect(jsonPath("$.countryCode").value("MK"));

        // Moving the country drops a city of another country; showFlag stays a separate choice.
        mockMvc.perform(patch("/v1/me/profile").header("Authorization", user.bearer())
                        .contentType(MediaType.APPLICATION_JSON).content("{\"cityId\":\"tirana\"}"))
                .andExpect(jsonPath("$.countryCode").value("AL"));
        mockMvc.perform(patch("/v1/me/profile").header("Authorization", user.bearer())
                        .contentType(MediaType.APPLICATION_JSON).content("{\"countryCode\":\"mk\"}"))
                .andExpect(jsonPath("$.countryCode").value("MK"))
                .andExpect(jsonPath("$.cityId").value((Object) null))
                .andExpect(jsonPath("$.showFlag").value(true));
    }

    @Test
    void profileRejectsAnUnknownCountryOrCityOrAMismatchedPair() throws Exception {
        TestApi api = new TestApi(mockMvc, objectMapper, jdbcTemplate);
        TestApi.User user = api.verifiedUser("geo");
        for (String body : new String[] {
                "{\"countryCode\":\"ZZ\"}",
                "{\"cityId\":\"gotham\"}",
                "{\"cityId\":\"skopje\",\"countryCode\":\"AL\"}",
                "{\"countryCode\":\"MKD\"}"}) {
            mockMvc.perform(patch("/v1/me/profile").header("Authorization", user.bearer())
                            .contentType(MediaType.APPLICATION_JSON).content(body))
                    .andExpect(status().is4xxClientError());
        }
        mockMvc.perform(get("/v1/me/profile").header("Authorization", user.bearer()))
                .andExpect(jsonPath("$.countryCode").value(not("ZZ")));
    }
}
