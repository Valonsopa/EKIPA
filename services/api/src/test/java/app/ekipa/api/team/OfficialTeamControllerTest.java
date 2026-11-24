package app.ekipa.api.team;

import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import app.ekipa.api.auth.LoginRequest;
import app.ekipa.api.auth.RegistrationResponse;
import app.ekipa.api.auth.TokenResponse;
import app.ekipa.api.auth.VerifyEmailRequest;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class OfficialTeamControllerTest {
    private static final String PASSWORD = "Secure-test-password-2026";
    private static final String ACTIVITY = "football";

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private JdbcTemplate jdbcTemplate;

    @Test
    void officialTeamCreationRequiresLicenseAndAddsOwnerAtomically() throws Exception {
        TestUser owner = verifiedUser();
        selectFootball(owner);
        String name = "Official " + UUID.randomUUID().toString().substring(0, 8);

        mockMvc.perform(post("/v1/teams")
                        .header("Authorization", bearer(owner.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(teamRequest(name)))
                .andExpect(status().isUnprocessableEntity());

        jdbcTemplate.update("""
                INSERT INTO team_creator_licenses (id, user_id, activity_slug, granted_at)
                VALUES (?, ?, ?, ?)
                """, UUID.randomUUID(), owner.registration().userId(), ACTIVITY, Instant.now());

        MvcResult created = mockMvc.perform(post("/v1/teams")
                        .header("Authorization", bearer(owner.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(teamRequest(name)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("PENDING"))
                .andExpect(jsonPath("$.memberCount").value(1))
                .andExpect(jsonPath("$.viewerStatus").value("OWNER"))
                .andReturn();

        mockMvc.perform(get("/v1/teams")
                        .param("q", name)
                        .param("locale", "en")
                        .header("Authorization", bearer(owner.tokens())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].activityName").value("Football"));

        UUID teamId = UUID.fromString(objectMapper.readTree(
                created.getResponse().getContentAsString()).get("id").asText());
        mockMvc.perform(post("/v1/teams/{id}", teamId)
                        .header("Authorization", bearer(owner.tokens())))
                .andExpect(status().isMethodNotAllowed());
    }

    @Test
    void oneActiveOfficialTeamPerUserAndActivityIsEnforced() throws Exception {
        TestUser owner = verifiedUser();
        selectFootball(owner);
        jdbcTemplate.update("""
                INSERT INTO team_creator_licenses (id, user_id, activity_slug, granted_at)
                VALUES (?, ?, ?, ?)
                """, UUID.randomUUID(), owner.registration().userId(), ACTIVITY, Instant.now());

        mockMvc.perform(post("/v1/teams")
                        .header("Authorization", bearer(owner.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(teamRequest("Alpha " + UUID.randomUUID())))
                .andExpect(status().isCreated());
        mockMvc.perform(post("/v1/teams")
                        .header("Authorization", bearer(owner.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(teamRequest("Beta " + UUID.randomUUID())))
                .andExpect(status().isConflict());
        org.junit.jupiter.api.Assertions.assertEquals(1, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM official_teams WHERE owner_user_id = ?",
                Integer.class, owner.registration().userId()));
        org.junit.jupiter.api.Assertions.assertEquals(1, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM official_team_memberships WHERE user_id = ?",
                Integer.class, owner.registration().userId()));
    }

    @Test
    void goldIRankIsAnAlternativeToCreatorLicense() throws Exception {
        TestUser owner = verifiedUser();
        selectFootball(owner);
        jdbcTemplate.update("""
                INSERT INTO player_activity_ranks
                    (user_id, activity_slug, rank_code, score, verified_at, source, updated_at)
                VALUES (?, ?, 'GOLD_I', 1000, ?, 'ADMIN', ?)
                """, owner.registration().userId(), ACTIVITY, Instant.now(), Instant.now());

        mockMvc.perform(post("/v1/teams")
                        .header("Authorization", bearer(owner.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(teamRequest("Gold " + UUID.randomUUID())))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("PENDING"));
    }

    @Test
    void oneUserCanHoldOfficialMembershipsForDifferentActivities() throws Exception {
        TestUser owner = verifiedUser();
        mockMvc.perform(put("/v1/me/activities")
                        .header("Authorization", bearer(owner.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"activitySlugs\":[\"football\",\"counter-strike-2\"]}"))
                .andExpect(status().isOk());
        for (String activity : new String[] {ACTIVITY, "counter-strike-2"}) {
            jdbcTemplate.update("""
                    INSERT INTO team_creator_licenses (id, user_id, activity_slug, granted_at)
                    VALUES (?, ?, ?, ?)
                    """, UUID.randomUUID(), owner.registration().userId(), activity, Instant.now());
        }

        mockMvc.perform(post("/v1/teams")
                        .header("Authorization", bearer(owner.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(teamRequest(ACTIVITY, "Football " + UUID.randomUUID())))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.activitySlug").value(ACTIVITY));
        mockMvc.perform(post("/v1/teams")
                        .header("Authorization", bearer(owner.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(teamRequest("counter-strike-2", "CS2 " + UUID.randomUUID())))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.activitySlug").value("counter-strike-2"));

        org.junit.jupiter.api.Assertions.assertEquals(2, jdbcTemplate.queryForObject("""
                SELECT COUNT(*) FROM official_team_memberships
                WHERE user_id = ? AND activity_slug IN ('football', 'counter-strike-2')
                """, Integer.class, owner.registration().userId()));
    }

    private String teamRequest(String name) {
        return teamRequest(ACTIVITY, name);
    }

    private String teamRequest(String activitySlug, String name) {
        return """
                {"activitySlug":"%s","name":"%s","description":"Competitive team"}
                """.formatted(activitySlug, name);
    }

    private void selectFootball(TestUser user) throws Exception {
        mockMvc.perform(put("/v1/me/activities")
                        .header("Authorization", bearer(user.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"activitySlugs\":[\"" + ACTIVITY + "\"]}"))
                .andExpect(status().isOk());
    }

    private TestUser verifiedUser() throws Exception {
        String username = "team_" + UUID.randomUUID().toString().substring(0, 8);
        String email = username + "@example.test";
        String request = """
                {"email":"%s","password":"%s","username":"%s","displayName":"%s",
                 "locale":"en","ageConfirmed":true}
                """.formatted(email, PASSWORD, username, username);
        MvcResult registrationResult = mockMvc.perform(post("/v1/auth/register")
                        .contentType(MediaType.APPLICATION_JSON).content(request))
                .andExpect(status().isCreated()).andReturn();
        RegistrationResponse registration = objectMapper.readValue(
                registrationResult.getResponse().getContentAsString(), RegistrationResponse.class);
        mockMvc.perform(post("/v1/auth/verify-email")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new VerifyEmailRequest(
                                registration.email(), registration.debugVerificationCode()))))
                .andExpect(status().isOk());
        MvcResult login = mockMvc.perform(post("/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new LoginRequest(registration.email(), PASSWORD))))
                .andExpect(status().isOk()).andReturn();
        return new TestUser(registration, objectMapper.readValue(
                login.getResponse().getContentAsString(), TokenResponse.class));
    }

    private static String bearer(TokenResponse tokens) {
        return "Bearer " + tokens.accessToken();
    }

    private record TestUser(RegistrationResponse registration, TokenResponse tokens) {}
}
