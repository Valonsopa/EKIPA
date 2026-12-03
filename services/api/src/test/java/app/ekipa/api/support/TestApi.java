package app.ekipa.api.support;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import app.ekipa.api.auth.LoginRequest;
import app.ekipa.api.auth.RegistrationResponse;
import app.ekipa.api.auth.TokenResponse;
import app.ekipa.api.auth.VerifyEmailRequest;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Instant;
import java.util.UUID;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/** Small helpers shared by integration tests: verified users, authenticated requests and fixtures. */
public final class TestApi {
    public static final String PASSWORD = "Secure-test-password-2026";

    private final MockMvc mockMvc;
    private final ObjectMapper objectMapper;
    private final JdbcTemplate jdbcTemplate;

    public TestApi(MockMvc mockMvc, ObjectMapper objectMapper, JdbcTemplate jdbcTemplate) {
        this.mockMvc = mockMvc;
        this.objectMapper = objectMapper;
        this.jdbcTemplate = jdbcTemplate;
    }

    public record User(UUID id, String username, TokenResponse tokens) {
        public String bearer() {
            return "Bearer " + tokens.accessToken();
        }
    }

    /** Registers, verifies and signs in a new user whose username starts with {@code prefix}. */
    public User verifiedUser(String prefix) throws Exception {
        String username = prefix + "_" + UUID.randomUUID().toString().substring(0, 8);
        String email = username + "@example.test";
        MvcResult registrationResult = mockMvc.perform(post("/v1/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"email":"%s","password":"%s","username":"%s","displayName":"%s",
                                 "locale":"en","ageConfirmed":true}
                                """.formatted(email, PASSWORD, username, username)))
                .andExpect(status().isCreated())
                .andReturn();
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
                .andExpect(status().isOk())
                .andReturn();
        return new User(registration.userId(), username,
                objectMapper.readValue(login.getResponse().getContentAsString(), TokenResponse.class));
    }

    /** Signs the user in again (a new session), for example after a test clock moved past the token lifetime. */
    public User login(User user) throws Exception {
        MvcResult login = mockMvc.perform(post("/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                new LoginRequest(user.username() + "@example.test", PASSWORD))))
                .andExpect(status().isOk())
                .andReturn();
        return new User(user.id(), user.username(),
                objectMapper.readValue(login.getResponse().getContentAsString(), TokenResponse.class));
    }

    public void selectActivities(User user, String... activitySlugs) throws Exception {
        mockMvc.perform(put("/v1/me/activities")
                        .header("Authorization", user.bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(java.util.Map.of("activitySlugs", activitySlugs))))
                .andExpect(status().isOk());
    }

    public void grantCreatorLicense(User user, String activitySlug) {
        jdbcTemplate.update("""
                INSERT INTO team_creator_licenses (id, user_id, activity_slug, granted_at)
                VALUES (?, ?, ?, ?)
                """, UUID.randomUUID(), user.id(), activitySlug, java.sql.Timestamp.from(Instant.now()));
    }

    public void makeFriends(User first, User second) {
        UUID low = first.id().compareTo(second.id()) < 0 ? first.id() : second.id();
        UUID high = first.id().compareTo(second.id()) < 0 ? second.id() : first.id();
        jdbcTemplate.update("INSERT INTO friendships (low_user_id, high_user_id) VALUES (?, ?)", low, high);
    }

    /** Creates the user's public "Looking to Play" post in {@code activitySlug} (the activity must be selected). */
    public UUID createPost(User user, String activitySlug) throws Exception {
        return createdId(post("/v1/availability"), user, """
                {"activitySlug":"%s","mode":"PLAYER_LFG","message":"Looking for a game","visibility":"PUBLIC",
                 "expiresAt":"%s"}
                """.formatted(activitySlug, Instant.now().plusSeconds(24 * 3600)));
    }

    /** Creates a casual match organised by {@code owner} (the activity must be selected). */
    public UUID createMatch(User owner, String activitySlug, Instant startAt) throws Exception {
        return createdId(post("/v1/matches"), owner, """
                {"activitySlug":"%s","title":"Casual game","description":"Looking for players",
                 "startAt":"%s","endAt":"%s","maxPlayers":4}
                """.formatted(activitySlug, startAt, startAt.plusSeconds(5400)));
    }

    /** Gives the user a staff role (SUPER_ADMIN or MODERATOR), as an operator would in the database. */
    public void grantRole(User user, String roleCode) {
        jdbcTemplate.update("INSERT INTO user_roles (user_id, role_code, granted_at) VALUES (?, ?, ?)",
                user.id(), roleCode, java.sql.Timestamp.from(Instant.now()));
    }

    /** Parses the response body as JSON, or returns null when it is empty. */
    public JsonNode json(MvcResult result) throws Exception {
        String body = result.getResponse().getContentAsString();
        return body.isEmpty() ? null : objectMapper.readTree(body);
    }

    public UUID createdId(MockHttpServletRequestBuilder request, User user, String body) throws Exception {
        MvcResult result = mockMvc.perform(request
                        .header("Authorization", user.bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().is2xxSuccessful())
                .andReturn();
        return UUID.fromString(json(result).get("id").asText());
    }

    public UUID createTeam(User owner, String activitySlug, String name) throws Exception {
        return createdId(post("/v1/teams"), owner, """
                {"activitySlug":"%s","name":"%s","description":"Test team"}
                """.formatted(activitySlug, name));
    }

    /** Invites {@code member} to the team and accepts the invitation, so they become a member. */
    public void addTeamMember(UUID teamId, User manager, User member) throws Exception {
        UUID invitationId = createdId(post("/v1/teams/{id}/invitations", teamId), manager,
                "{\"userId\":\"" + member.id() + "\"}");
        mockMvc.perform(post("/v1/teams/invitations/{invitationId}/accept", invitationId)
                        .header("Authorization", member.bearer()))
                .andExpect(status().isNoContent());
    }
}
