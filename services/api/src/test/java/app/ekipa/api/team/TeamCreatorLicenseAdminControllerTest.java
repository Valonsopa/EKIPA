package app.ekipa.api.team;

import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.nullValue;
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
class TeamCreatorLicenseAdminControllerTest {
    private static final String PASSWORD = "Secure-test-password-2026";
    private static final String ACTIVITY = "football";

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private JdbcTemplate jdbcTemplate;

    @Test
    void regularUserCannotInspectOrManageCreatorLicenses() throws Exception {
        TestUser regularUser = verifiedUser();
        TestUser target = verifiedUser();

        mockMvc.perform(get("/v1/admin/team-creator-licenses")
                        .header("Authorization", bearer(regularUser.tokens())))
                .andExpect(status().isForbidden());
        mockMvc.perform(post("/v1/admin/team-creator-licenses")
                        .header("Authorization", bearer(regularUser.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(grantRequest(target.registration().userId(), Instant.now().plusSeconds(3600))))
                .andExpect(status().isForbidden());
        org.junit.jupiter.api.Assertions.assertEquals(0, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM team_creator_licenses WHERE user_id = ?",
                Integer.class, target.registration().userId()));
    }

    @Test
    void superAdminGrantAndRevocationAreAuditedAndControlTeamEligibility() throws Exception {
        TestUser admin = verifiedUser();
        TestUser target = verifiedUser();
        UUID adminId = admin.registration().userId();
        UUID targetId = target.registration().userId();
        jdbcTemplate.update("""
                INSERT INTO user_roles (user_id, role_code, granted_at)
                VALUES (?, 'SUPER_ADMIN', CURRENT_TIMESTAMP)
                """, adminId);
        selectFootball(target);

        MvcResult grant = mockMvc.perform(post("/v1/admin/team-creator-licenses")
                        .header("Authorization", bearer(admin.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(grantRequest(targetId, Instant.now().plusSeconds(86400))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.userId").value(targetId.toString()))
                .andExpect(jsonPath("$.activitySlug").value(ACTIVITY))
                .andExpect(jsonPath("$.grantedBy").value(adminId.toString()))
                .andReturn();
        UUID licenseId = UUID.fromString(
                objectMapper.readTree(grant.getResponse().getContentAsString()).get("id").asText());

        mockMvc.perform(get("/v1/admin/team-creator-licenses")
                        .header("Authorization", bearer(admin.tokens())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.id == '%s')].userId".formatted(licenseId),
                        org.hamcrest.Matchers.contains(targetId.toString())));
        mockMvc.perform(post("/v1/admin/team-creator-licenses")
                        .header("Authorization", bearer(admin.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(grantRequest(targetId, null)))
                .andExpect(status().isConflict());
        mockMvc.perform(post("/v1/teams")
                        .header("Authorization", bearer(target.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(teamRequest("Licensed " + UUID.randomUUID())))
                .andExpect(status().isCreated());

        jdbcTemplate.update("UPDATE team_creator_licenses SET expires_at = ? WHERE id = ?",
                java.sql.Timestamp.from(Instant.now().minusSeconds(1)), licenseId);
        mockMvc.perform(post("/v1/teams")
                        .header("Authorization", bearer(target.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(teamRequest("Expired " + UUID.randomUUID())))
                .andExpect(status().isUnprocessableEntity());
        mockMvc.perform(post("/v1/admin/team-creator-licenses")
                        .header("Authorization", bearer(admin.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(grantRequest(targetId, null)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").value(licenseId.toString()))
                .andExpect(jsonPath("$.revokedAt").value(nullValue()));
        mockMvc.perform(post("/v1/teams")
                        .header("Authorization", bearer(target.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(teamRequest("Renewed " + UUID.randomUUID())))
                .andExpect(status().isConflict());

        mockMvc.perform(post("/v1/admin/team-creator-licenses/{id}/revoke", licenseId)
                        .header("Authorization", bearer(admin.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reason\":\"Pilot authorization ended\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.revokedAt").exists());
        jdbcTemplate.update("DELETE FROM user_rate_limits WHERE user_id = ? AND action = 'team-create'", targetId);
        mockMvc.perform(post("/v1/teams")
                        .header("Authorization", bearer(target.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(teamRequest("After revoke " + UUID.randomUUID())))
                .andExpect(status().isUnprocessableEntity());

        mockMvc.perform(get("/v1/admin/team-creator-licenses")
                        .param("userId", targetId.toString())
                        .header("Authorization", bearer(admin.tokens())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].revokedAt").exists());
        mockMvc.perform(get("/v1/admin/team-creator-licenses/{id}/events", licenseId)
                        .header("Authorization", bearer(admin.tokens())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(3)))
                .andExpect(jsonPath("$[0].action").value("REVOKED"))
                .andExpect(jsonPath("$[0].actorUserId").value(adminId.toString()))
                .andExpect(jsonPath("$[0].reason").value("Pilot authorization ended"))
                .andExpect(jsonPath("$[1].action").value("GRANTED"))
                .andExpect(jsonPath("$[1].targetUserId").value(targetId.toString()))
                .andExpect(jsonPath("$[2].action").value("GRANTED"));

        mockMvc.perform(post("/v1/admin/team-creator-licenses")
                        .header("Authorization", bearer(admin.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(grantRequest(targetId, Instant.now().minusSeconds(1))))
                .andExpect(status().isUnprocessableEntity());
    }

    private String grantRequest(UUID userId, Instant expiresAt) throws Exception {
        return objectMapper.writeValueAsString(new TeamCreatorLicenseGrantRequest(
                userId, ACTIVITY, expiresAt, "Approved pilot organizer"));
    }

    private String teamRequest(String name) {
        return """
                {"activitySlug":"%s","name":"%s","description":"Competitive team"}
                """.formatted(ACTIVITY, name);
    }

    private void selectFootball(TestUser user) throws Exception {
        mockMvc.perform(put("/v1/me/activities")
                        .header("Authorization", bearer(user.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"activitySlugs\":[\"" + ACTIVITY + "\"]}"))
                .andExpect(status().isOk());
    }

    private TestUser verifiedUser() throws Exception {
        String username = "license_" + UUID.randomUUID().toString().substring(0, 8);
        String email = username + "@example.test";
        String registrationRequest = """
                {"email":"%s","password":"%s","username":"%s","displayName":"%s",
                 "locale":"en","ageConfirmed":true}
                """.formatted(email, PASSWORD, username, username);
        MvcResult registrationResponse = mockMvc.perform(post("/v1/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(registrationRequest))
                .andExpect(status().isCreated())
                .andReturn();
        RegistrationResponse registration = objectMapper.readValue(
                registrationResponse.getResponse().getContentAsString(), RegistrationResponse.class);
        mockMvc.perform(post("/v1/auth/verify-email")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new VerifyEmailRequest(
                                registration.email(), registration.debugVerificationCode()))))
                .andExpect(status().isOk());
        MvcResult loginResponse = mockMvc.perform(post("/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new LoginRequest(registration.email(), PASSWORD))))
                .andExpect(status().isOk())
                .andReturn();
        return new TestUser(
                registration,
                objectMapper.readValue(loginResponse.getResponse().getContentAsString(), TokenResponse.class));
    }

    private static String bearer(TokenResponse tokens) {
        return "Bearer " + tokens.accessToken();
    }

    private record TestUser(RegistrationResponse registration, TokenResponse tokens) {}
}
