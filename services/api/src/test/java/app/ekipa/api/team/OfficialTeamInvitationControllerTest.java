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
import com.fasterxml.jackson.databind.JsonNode;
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
class OfficialTeamInvitationControllerTest {
    private static final String PASSWORD = "Secure-test-password-2026";
    private static final String ACTIVITY = "football";

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private JdbcTemplate jdbcTemplate;

    @Test
    void ownerCanInviteAndInviteeCanAcceptOnce() throws Exception {
        TestUser owner = verifiedUser("owner");
        TestUser invitee = verifiedUser("invitee");
        selectFootball(owner);
        selectFootball(invitee);
        jdbcTemplate.update("""
                INSERT INTO team_creator_licenses (id, user_id, activity_slug, granted_at)
                VALUES (?, ?, ?, ?)
                """, UUID.randomUUID(), owner.registration().userId(), ACTIVITY, Instant.now());

        MvcResult team = mockMvc.perform(post("/v1/teams")
                        .header("Authorization", bearer(owner.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"activitySlug":"football","name":"Invite %s","description":"Roster"}
                                """.formatted(UUID.randomUUID())))
                .andExpect(status().isCreated()).andReturn();
        UUID teamId = UUID.fromString(objectMapper.readTree(
                team.getResponse().getContentAsString()).get("id").asText());

        MvcResult invite = mockMvc.perform(post("/v1/teams/{id}/invitations", teamId)
                        .header("Authorization", bearer(owner.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new OfficialTeamInviteRequest(
                                invitee.registration().userId()))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("PENDING"))
                .andExpect(jsonPath("$.incoming").value(false))
                .andReturn();
        UUID invitationId = UUID.fromString(objectMapper.readTree(
                invite.getResponse().getContentAsString()).get("id").asText());

        mockMvc.perform(get("/v1/teams/invitations")
                        .header("Authorization", bearer(invitee.tokens())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].incoming").value(true));
        mockMvc.perform(post("/v1/teams/invitations/{id}/accept", invitationId)
                        .header("Authorization", bearer(invitee.tokens())))
                .andExpect(status().isNoContent());
        mockMvc.perform(get("/v1/teams/{id}/members", teamId)
                        .header("Authorization", bearer(invitee.tokens())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(2)))
                .andExpect(jsonPath("$[0].role").value("OWNER"));
        mockMvc.perform(post("/v1/teams/{teamId}/members/{memberId}/role", teamId, invitee.registration().userId())
                        .header("Authorization", bearer(owner.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"role\":\"captain\"}"))
                .andExpect(status().isNoContent());
        mockMvc.perform(post("/v1/teams/{teamId}/members/{memberId}/role", teamId, owner.registration().userId())
                        .header("Authorization", bearer(invitee.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"role\":\"member\"}"))
                .andExpect(status().isNotFound());
        mockMvc.perform(post("/v1/teams/{id}/leave", teamId)
                        .header("Authorization", bearer(invitee.tokens())))
                .andExpect(status().isNoContent());
        mockMvc.perform(post("/v1/teams/{id}/leave", teamId)
                        .header("Authorization", bearer(owner.tokens())))
                .andExpect(status().isConflict());
        mockMvc.perform(post("/v1/teams/invitations/{id}/accept", invitationId)
                        .header("Authorization", bearer(invitee.tokens())))
                .andExpect(status().isConflict());
    }

    @Test
    void blockPreventsTeamInvitation() throws Exception {
        TestUser owner = verifiedUser("block_owner");
        TestUser invitee = verifiedUser("block_invitee");
        selectFootball(owner);
        selectFootball(invitee);
        jdbcTemplate.update("""
                INSERT INTO team_creator_licenses (id, user_id, activity_slug, granted_at)
                VALUES (?, ?, ?, ?)
                """, UUID.randomUUID(), owner.registration().userId(), ACTIVITY, Instant.now());
        MvcResult team = mockMvc.perform(post("/v1/teams")
                        .header("Authorization", bearer(owner.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"activitySlug":"football","name":"Blocked %s"}
                                """.formatted(UUID.randomUUID())))
                .andExpect(status().isCreated()).andReturn();
        UUID teamId = UUID.fromString(objectMapper.readTree(
                team.getResponse().getContentAsString()).get("id").asText());
        jdbcTemplate.update("INSERT INTO user_blocks (blocker_user_id, blocked_user_id) VALUES (?, ?)",
                owner.registration().userId(), invitee.registration().userId());
        mockMvc.perform(post("/v1/teams/{id}/invitations", teamId)
                        .header("Authorization", bearer(owner.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new OfficialTeamInviteRequest(
                                invitee.registration().userId()))))
                .andExpect(status().isForbidden());
    }

    private void selectFootball(TestUser user) throws Exception {
        mockMvc.perform(put("/v1/me/activities")
                .header("Authorization", bearer(user.tokens()))
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"activitySlugs\":[\"football\"]}")).andExpect(status().isOk());
    }

    private TestUser verifiedUser(String prefix) throws Exception {
        String username = prefix + "_" + UUID.randomUUID().toString().substring(0, 8);
        String email = username + "@example.test";
        MvcResult registrationResult = mockMvc.perform(post("/v1/auth/register")
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"email":"%s","password":"%s","username":"%s","displayName":"%s",
                         "locale":"en","ageConfirmed":true}
                        """.formatted(email, PASSWORD, username, username)))
                .andExpect(status().isCreated()).andReturn();
        RegistrationResponse registration = objectMapper.readValue(
                registrationResult.getResponse().getContentAsString(), RegistrationResponse.class);
        mockMvc.perform(post("/v1/auth/verify-email").contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(new VerifyEmailRequest(
                        registration.email(), registration.debugVerificationCode()))))
                .andExpect(status().isOk());
        MvcResult login = mockMvc.perform(post("/v1/auth/login").contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(new LoginRequest(registration.email(), PASSWORD))))
                .andExpect(status().isOk()).andReturn();
        return new TestUser(registration, objectMapper.readValue(
                login.getResponse().getContentAsString(), TokenResponse.class));
    }

    private static String bearer(TokenResponse tokens) { return "Bearer " + tokens.accessToken(); }
    private record TestUser(RegistrationResponse registration, TokenResponse tokens) {}
}
