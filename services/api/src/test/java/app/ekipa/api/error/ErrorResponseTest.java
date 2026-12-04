package app.ekipa.api.error;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.not;
import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import app.ekipa.api.support.TestApi;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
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

/** Every error response carries a machine-readable code and never an exception message (contract section 1). */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class ErrorResponseTest {
    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private JdbcTemplate jdbcTemplate;
    private TestApi api;

    @BeforeEach
    void setUp() {
        api = new TestApi(mockMvc, objectMapper, jdbcTemplate);
    }

    @Test
    void validationFailuresListFieldsAndCodes() throws Exception {
        mockMvc.perform(post("/v1/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"email":"not-an-email","password":"short","username":"a b",
                                 "displayName":"","locale":"de","ageConfirmed":true}
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.fieldErrors[?(@.field == 'email')].code").value(contains("INVALID_FORMAT")))
                .andExpect(jsonPath("$.fieldErrors[?(@.field == 'password')].code").value(contains("TOO_SHORT")))
                .andExpect(jsonPath("$.fieldErrors[?(@.field == 'username')].code").value(contains("INVALID_FORMAT")))
                .andExpect(jsonPath("$.fieldErrors[?(@.field == 'displayName')].code").value(contains("REQUIRED")))
                .andExpect(jsonPath("$.fieldErrors[?(@.field == 'locale')].code").value(contains("INVALID_FORMAT")));
    }

    @Test
    void unreadableBodyIsAValidationFailure() throws Exception {
        mockMvc.perform(post("/v1/auth/login").contentType(MediaType.APPLICATION_JSON).content("{not json"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.fieldErrors[0].field").value("body"));
        mockMvc.perform(post("/v1/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"a@example.test\",\"password\":\"x\",\"extra\":1}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.fieldErrors[0].field").value("extra"));
    }

    @Test
    void genericErrorsGetTheCodeOfTheirStatusWithoutMessages() throws Exception {
        mockMvc.perform(get("/v1/matches/{id}", UUID.randomUUID()))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHENTICATED"));
        TestApi.User user = api.verifiedUser("errors");
        mockMvc.perform(get("/v1/matches/{id}", UUID.randomUUID()).header("Authorization", user.bearer()))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"))
                .andExpect(content().string(not(containsString("Match not found"))));
        mockMvc.perform(get("/v1/matches/not-a-uuid").header("Authorization", user.bearer()))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.fieldErrors[0].field").value("id"));
        mockMvc.perform(get("/v1/players/search").param("q", "a").header("Authorization", user.bearer()))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.fieldErrors[0].field").value("q"))
                .andExpect(jsonPath("$.fieldErrors[0].code").value("TOO_SHORT"));
        mockMvc.perform(get("/v1/no-such-endpoint").header("Authorization", user.bearer()))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));
        mockMvc.perform(get("/v1/admin/dashboard").header("Authorization", user.bearer()))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FORBIDDEN"));
    }

    @Test
    void contractListsEveryErrorCode() throws Exception {
        Path contract = Path.of("..", "..", "packages", "contracts", "openapi.yaml");
        String yaml = Files.readString(contract, StandardCharsets.UTF_8).replace("\r\n", "\n");
        String errorSchema = yaml.substring(yaml.indexOf("\n    ErrorProblem:"));
        java.util.regex.Matcher nextSchema = java.util.regex.Pattern.compile("\n    [A-Z]").matcher(errorSchema);
        if (nextSchema.find(1)) {
            errorSchema = errorSchema.substring(0, nextSchema.start());
        }
        for (ErrorCode code : ErrorCode.values()) {
            assertThat(errorSchema).as("openapi.yaml ErrorProblem.code lists " + code).contains("- " + code.name() + "\n");
        }
        for (FieldErrorCode code : FieldErrorCode.values()) {
            assertThat(yaml).as("openapi.yaml FieldError.code lists " + code).contains(code.name());
        }
    }
}
