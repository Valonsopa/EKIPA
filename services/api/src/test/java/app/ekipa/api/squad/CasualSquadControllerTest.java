package app.ekipa.api.squad;

import static org.hamcrest.Matchers.hasSize;
import static org.junit.jupiter.api.Assertions.assertTrue;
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
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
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
class CasualSquadControllerTest {
    private static final String PASSWORD = "Secure-test-password-2026";
    private static final String ACTIVITY = "football";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Test
    void casualSquadCanBeFoundJoinedLeftRejoinedAndCancelled() throws Exception {
        TestUser owner = verifiedUser();
        TestUser member = verifiedUser();
        TestUser other = verifiedUser();
        selectFootball(owner);
        selectFootball(member);
        selectFootball(other);
        String name = "Squad " + UUID.randomUUID().toString().substring(0, 8);

        MvcResult created = mockMvc.perform(post("/v1/casual-squads")
                        .header("Authorization", bearer(owner.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(squadRequest(name, 2)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.memberCount").value(1))
                .andExpect(jsonPath("$.status").value("OPEN"))
                .andExpect(jsonPath("$.viewerStatus").value("OWNER"))
                .andReturn();
        UUID squadId = UUID.fromString(
                objectMapper.readTree(created.getResponse().getContentAsString()).get("id").asText());

        mockMvc.perform(get("/v1/casual-squads")
                        .param("activity", ACTIVITY)
                        .param("q", name)
                        .param("locale", "en")
                        .header("Authorization", bearer(other.tokens())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].activityName").value("Football"))
                .andExpect(jsonPath("$[0].viewerStatus").value("NONE"));
        mockMvc.perform(post("/v1/casual-squads/{id}/join", squadId)
                        .header("Authorization", bearer(member.tokens())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.memberCount").value(2))
                .andExpect(jsonPath("$.status").value("FULL"))
                .andExpect(jsonPath("$.viewerStatus").value("MEMBER"));
        mockMvc.perform(post("/v1/casual-squads/{id}/join", squadId)
                        .header("Authorization", bearer(other.tokens())))
                .andExpect(status().isConflict());
        jdbcTemplate.update("UPDATE player_profiles SET visibility = 'PRIVATE' WHERE user_id = ?",
                owner.registration().userId());
        mockMvc.perform(post("/v1/casual-squads/{id}/leave", squadId)
                        .header("Authorization", bearer(member.tokens())))
                .andExpect(status().isNoContent());
        mockMvc.perform(get("/v1/casual-squads")
                        .param("q", name)
                        .header("Authorization", bearer(owner.tokens())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].memberCount").value(1))
                .andExpect(jsonPath("$[0].status").value("OPEN"));
        jdbcTemplate.update("UPDATE player_profiles SET visibility = 'PUBLIC' WHERE user_id = ?",
                owner.registration().userId());
        mockMvc.perform(post("/v1/casual-squads/{id}/join", squadId)
                        .header("Authorization", bearer(member.tokens())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("FULL"));
        mockMvc.perform(post("/v1/casual-squads/{id}/leave", squadId)
                        .header("Authorization", bearer(owner.tokens())))
                .andExpect(status().isConflict());
        mockMvc.perform(post("/v1/casual-squads/{id}/cancel", squadId)
                        .header("Authorization", bearer(owner.tokens())))
                .andExpect(status().isNoContent());
        mockMvc.perform(get("/v1/casual-squads")
                        .param("q", name)
                        .header("Authorization", bearer(owner.tokens())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(0)));
        mockMvc.perform(post("/v1/casual-squads/{id}/cancel", squadId)
                        .header("Authorization", bearer(other.tokens())))
                .andExpect(status().isNotFound());
    }

    @Test
    void casualSquadJoinIsCapacitySafeUnderConcurrentRequests() throws Exception {
        TestUser owner = verifiedUser();
        TestUser first = verifiedUser();
        TestUser second = verifiedUser();
        selectFootball(owner);
        selectFootball(first);
        selectFootball(second);
        String name = "Race " + UUID.randomUUID().toString().substring(0, 8);
        MvcResult created = mockMvc.perform(post("/v1/casual-squads")
                        .header("Authorization", bearer(owner.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(squadRequest(name, 2)))
                .andExpect(status().isCreated())
                .andReturn();
        UUID squadId = UUID.fromString(
                objectMapper.readTree(created.getResponse().getContentAsString()).get("id").asText());

        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch start = new CountDownLatch(1);
        ExecutorService executor = Executors.newFixedThreadPool(2);
        try {
            Future<Integer> firstStatus = executor.submit(() -> joinAfterBarrier(first, squadId, ready, start));
            Future<Integer> secondStatus = executor.submit(() -> joinAfterBarrier(second, squadId, ready, start));
            assertTrue(ready.await(5, TimeUnit.SECONDS));
            start.countDown();
            int one = firstStatus.get(15, TimeUnit.SECONDS);
            int two = secondStatus.get(15, TimeUnit.SECONDS);
            org.junit.jupiter.api.Assertions.assertEquals(1, (one == 200 ? 1 : 0) + (two == 200 ? 1 : 0));
            org.junit.jupiter.api.Assertions.assertEquals(1, (one == 409 ? 1 : 0) + (two == 409 ? 1 : 0));
        } finally {
            executor.shutdownNow();
        }
        mockMvc.perform(get("/v1/casual-squads")
                        .param("q", name)
                        .header("Authorization", bearer(owner.tokens())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].memberCount").value(2))
                .andExpect(jsonPath("$[0].status").value("FULL"));
    }

    @Test
    void casualSquadsRequireSelectedActivityAndRespectBlocks() throws Exception {
        TestUser owner = verifiedUser();
        TestUser blocked = verifiedUser();
        String name = "Private " + UUID.randomUUID().toString().substring(0, 8);
        mockMvc.perform(post("/v1/casual-squads")
                        .header("Authorization", bearer(owner.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(squadRequest(name, 4)))
                .andExpect(status().isUnprocessableEntity());

        selectFootball(owner);
        selectFootball(blocked);
        mockMvc.perform(post("/v1/casual-squads")
                        .header("Authorization", bearer(owner.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(squadRequest(name, 4)))
                .andExpect(status().isCreated());
        jdbcTemplate.update("INSERT INTO user_blocks (blocker_user_id, blocked_user_id) VALUES (?, ?)",
                owner.registration().userId(), blocked.registration().userId());
        mockMvc.perform(get("/v1/casual-squads")
                        .param("q", name)
                        .header("Authorization", bearer(blocked.tokens())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(0)));
    }

    @Test
    void playerInOfficialTeamCanJoinCasualSquadForSameActivity() throws Exception {
        TestUser teamMember = verifiedUser();
        TestUser squadOwner = verifiedUser();
        selectFootball(teamMember);
        selectFootball(squadOwner);
        UUID officialTeamId = UUID.randomUUID();
        String teamName = "Official " + UUID.randomUUID().toString().substring(0, 8);
        Instant now = Instant.now();
        jdbcTemplate.update("""
                INSERT INTO official_teams
                    (id, owner_user_id, activity_slug, name, name_normalized, description,
                     status, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, 'ACTIVE', ?, ?)
                """,
                officialTeamId, teamMember.registration().userId(), ACTIVITY, teamName,
                teamName.toLowerCase(java.util.Locale.ROOT), "Official roster", now, now);
        jdbcTemplate.update("""
                INSERT INTO official_team_memberships
                    (team_id, user_id, activity_slug, role, joined_at)
                VALUES (?, ?, ?, 'OWNER', ?)
                """, officialTeamId, teamMember.registration().userId(), ACTIVITY, now);

        String squadName = "Casual " + UUID.randomUUID().toString().substring(0, 8);
        MvcResult created = mockMvc.perform(post("/v1/casual-squads")
                        .header("Authorization", bearer(squadOwner.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(squadRequest(squadName, 2)))
                .andExpect(status().isCreated())
                .andReturn();
        UUID squadId = UUID.fromString(
                objectMapper.readTree(created.getResponse().getContentAsString()).get("id").asText());

        mockMvc.perform(post("/v1/casual-squads/{id}/join", squadId)
                        .header("Authorization", bearer(teamMember.tokens())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.memberCount").value(2))
                .andExpect(jsonPath("$.viewerStatus").value("MEMBER"));
        org.junit.jupiter.api.Assertions.assertEquals(1, jdbcTemplate.queryForObject("""
                SELECT COUNT(*) FROM official_team_memberships
                WHERE user_id = ? AND activity_slug = ?
                """, Integer.class, teamMember.registration().userId(), ACTIVITY));
        org.junit.jupiter.api.Assertions.assertEquals(1, jdbcTemplate.queryForObject("""
                SELECT COUNT(*) FROM casual_squad_members
                WHERE squad_id = ? AND user_id = ? AND status = 'ACTIVE'
                """, Integer.class, squadId, teamMember.registration().userId()));
    }

    private int joinAfterBarrier(
            TestUser user, UUID squadId, CountDownLatch ready, CountDownLatch start) throws Exception {
        ready.countDown();
        if (!start.await(5, TimeUnit.SECONDS)) throw new IllegalStateException("Start barrier timed out");
        return mockMvc.perform(post("/v1/casual-squads/{id}/join", squadId)
                        .header("Authorization", bearer(user.tokens())))
                .andReturn()
                .getResponse()
                .getStatus();
    }

    private String squadRequest(String name, int maxMembers) {
        return """
                {
                  "activitySlug":"%s",
                  "formatCode":"5v5",
                  "name":"%s",
                  "description":"Casual players",
                  "maxMembers":%d
                }
                """.formatted(ACTIVITY, name, maxMembers);
    }

    private void selectFootball(TestUser user) throws Exception {
        mockMvc.perform(put("/v1/me/activities")
                        .header("Authorization", bearer(user.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"activitySlugs\":[\"" + ACTIVITY + "\"]}"))
                .andExpect(status().isOk());
    }

    private TestUser verifiedUser() throws Exception {
        String username = "squad_" + UUID.randomUUID().toString().substring(0, 8);
        String email = username + "@example.test";
        String registrationRequest = """
                {
                  "email":"%s",
                  "password":"%s",
                  "username":"%s",
                  "displayName":"Player %s",
                  "locale":"en",
                  "ageConfirmed":true
                }
                """.formatted(email, PASSWORD, username, username);
        MvcResult registrationResult = mockMvc.perform(post("/v1/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(registrationRequest))
                .andExpect(status().isCreated())
                .andReturn();
        RegistrationResponse registration = objectMapper.readValue(
                registrationResult.getResponse().getContentAsString(), RegistrationResponse.class);
        mockMvc.perform(post("/v1/auth/verify-email")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new VerifyEmailRequest(
                                registration.email(), registration.debugVerificationCode()))))
                .andExpect(status().isOk());
        MvcResult loginResult = mockMvc.perform(post("/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new LoginRequest(registration.email(), PASSWORD))))
                .andExpect(status().isOk())
                .andReturn();
        return new TestUser(
                registration,
                objectMapper.readValue(loginResult.getResponse().getContentAsString(), TokenResponse.class));
    }

    private static String bearer(TokenResponse tokens) {
        return "Bearer " + tokens.accessToken();
    }

    private record TestUser(RegistrationResponse registration, TokenResponse tokens) {
    }
}
