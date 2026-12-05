package app.ekipa.api.match;

import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.hasSize;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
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
class MatchControllerTest {
    private static final String PASSWORD = "Secure-test-password-2026";
    private static final String ACTIVITY = "counter-strike-2";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Test
    void matchOwnerCanManageAttendanceOnlyDuringTheMatchWindow() throws Exception {
        TestUser owner = verifiedUser();
        TestUser participant = verifiedUser();
        selectActivity(owner);
        selectActivity(participant);
        Instant startAt = Instant.now().plusSeconds(3600);
        String title = "checkin" + UUID.randomUUID().toString().replace("-", "").substring(0, 8);
        MvcResult created = mockMvc.perform(post("/v1/matches")
                        .header("Authorization", bearer(owner.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(matchRequest(startAt, startAt.plusSeconds(5400), 3, title)))
                .andExpect(status().isCreated())
                .andReturn();
        UUID matchId = UUID.fromString(
                objectMapper.readTree(created.getResponse().getContentAsString()).get("id").asText());
        UUID participantId = participant.registration().userId();
        UUID ownerId = owner.registration().userId();
        mockMvc.perform(post("/v1/matches/{id}/join", matchId)
                        .header("Authorization", bearer(participant.tokens())))
                .andExpect(status().isOk());

        mockMvc.perform(get("/v1/matches/{id}/participants", matchId)
                        .header("Authorization", bearer(owner.tokens())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(2)))
                .andExpect(jsonPath("$[?(@.userId == '%s')]".formatted(participantId), hasSize(1)));
        mockMvc.perform(get("/v1/matches/{id}/participants", matchId)
                        .header("Authorization", bearer(participant.tokens())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(2)));
        mockMvc.perform(post("/v1/matches/{id}/participants/{participantId}/check-in", matchId, participantId)
                        .header("Authorization", bearer(participant.tokens())))
                .andExpect(status().isNotFound());

        mockMvc.perform(post("/v1/matches/{id}/participants/{participantId}/check-in", matchId, participantId)
                        .header("Authorization", bearer(owner.tokens())))
                .andExpect(status().isConflict());
        Instant activeStart = Instant.now().minusSeconds(60);
        Instant activeEnd = Instant.now().plusSeconds(1800);
        jdbcTemplate.update("UPDATE matches SET start_at = ?, end_at = ? WHERE id = ?",
                java.sql.Timestamp.from(activeStart), java.sql.Timestamp.from(activeEnd), matchId);

        mockMvc.perform(post("/v1/matches/{id}/participants/{participantId}/check-in", matchId, participantId)
                        .header("Authorization", bearer(owner.tokens())))
                .andExpect(status().isNoContent());
        java.sql.Timestamp firstCheckIn = jdbcTemplate.queryForObject("""
                SELECT checked_in_at FROM match_participants WHERE match_id = ? AND user_id = ?
                """, java.sql.Timestamp.class, matchId, participantId);
        mockMvc.perform(post("/v1/matches/{id}/participants/{participantId}/check-in", matchId, participantId)
                        .header("Authorization", bearer(owner.tokens())))
                .andExpect(status().isNoContent());
        assertEquals(firstCheckIn, jdbcTemplate.queryForObject("""
                SELECT checked_in_at FROM match_participants WHERE match_id = ? AND user_id = ?
                """, java.sql.Timestamp.class, matchId, participantId));
        assertEquals(ownerId, jdbcTemplate.queryForObject("""
                SELECT checked_in_by FROM match_participants WHERE match_id = ? AND user_id = ?
                """, UUID.class, matchId, participantId));
        mockMvc.perform(get("/v1/matches/{id}/participants", matchId)
                        .header("Authorization", bearer(owner.tokens())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.userId == '%s' && @.checkedInAt != null)]".formatted(participantId),
                        hasSize(1)));

        UUID unknownParticipant = UUID.randomUUID();
        mockMvc.perform(post("/v1/matches/{id}/participants/{participantId}/check-in",
                        matchId, unknownParticipant)
                        .header("Authorization", bearer(owner.tokens())))
                .andExpect(status().isNotFound());
        mockMvc.perform(post("/v1/matches/{id}/cancel", matchId)
                        .header("Authorization", bearer(owner.tokens())))
                .andExpect(status().isNoContent());
        mockMvc.perform(post("/v1/matches/{id}/participants/{participantId}/check-in", matchId, ownerId)
                        .header("Authorization", bearer(owner.tokens())))
                .andExpect(status().isConflict());
    }

    @Test
    void casualMatchJoinWaitlistAndPromotionRespectCapacity() throws Exception {
        TestUser owner = verifiedUser();
        TestUser participant = verifiedUser();
        TestUser waiting = verifiedUser();
        TestUser rejected = verifiedUser();
        selectActivity(owner);
        selectActivity(participant);
        selectActivity(waiting);
        selectActivity(rejected);
        Instant startAt = Instant.now().plusSeconds(3600);
        Instant endAt = startAt.plusSeconds(5400);
        String title = "offer" + UUID.randomUUID().toString().replace("-", "").substring(0, 8);
        MvcResult created = mockMvc.perform(post("/v1/matches")
                        .header("Authorization", bearer(owner.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(matchRequest(startAt, endAt, 2, title)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("OPEN"))
                .andExpect(jsonPath("$.participantCount").value(1))
                .andExpect(jsonPath("$.availableSpots").value(1))
                .andExpect(jsonPath("$.viewerStatus").value("OWNER"))
                .andReturn();
        UUID matchId = UUID.fromString(
                objectMapper.readTree(created.getResponse().getContentAsString()).get("id").asText());

        mockMvc.perform(get("/v1/matches")
                        .param("activity", ACTIVITY)
                        .param("q", title)
                        .header("Authorization", bearer(owner.tokens())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.id == '%s')]".formatted(matchId), hasSize(1)));
        mockMvc.perform(post("/v1/matches/{id}/join", matchId)
                        .header("Authorization", bearer(participant.tokens())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("FULL"))
                .andExpect(jsonPath("$.participantCount").value(2))
                .andExpect(jsonPath("$.availableSpots").value(0))
                .andExpect(jsonPath("$.viewerStatus").value("PARTICIPANT"));
        mockMvc.perform(post("/v1/matches/{id}/join", matchId)
                        .header("Authorization", bearer(rejected.tokens())))
                .andExpect(status().isConflict());
        mockMvc.perform(post("/v1/matches/{id}/waitlist", matchId)
                        .header("Authorization", bearer(waiting.tokens())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("FULL"))
                .andExpect(jsonPath("$.viewerStatus").value("WAITLISTED"));
        mockMvc.perform(post("/v1/matches/{id}/waitlist", matchId)
                        .header("Authorization", bearer(rejected.tokens())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.viewerStatus").value("WAITLISTED"));
        mockMvc.perform(post("/v1/matches/{id}/leave", matchId)
                        .header("Authorization", bearer(waiting.tokens())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.participantCount").value(2))
                .andExpect(jsonPath("$.viewerStatus").value("NONE"));
        mockMvc.perform(get("/v1/matches/{id}", matchId)
                        .header("Authorization", bearer(rejected.tokens())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.viewerStatus").value("WAITLISTED"));
        mockMvc.perform(post("/v1/matches/{id}/waitlist", matchId)
                        .header("Authorization", bearer(waiting.tokens())))
                .andExpect(status().isOk());
        jdbcTemplate.update("UPDATE match_waitlist SET created_at = ? WHERE match_id = ? AND user_id = ?",
                java.sql.Timestamp.from(Instant.now().minusSeconds(10)), matchId,
                rejected.registration().userId());
        jdbcTemplate.update("UPDATE match_waitlist SET created_at = ? WHERE match_id = ? AND user_id = ?",
                java.sql.Timestamp.from(Instant.now()), matchId, waiting.registration().userId());

        mockMvc.perform(post("/v1/matches/{id}/leave", matchId)
                        .header("Authorization", bearer(participant.tokens())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("FULL"))
                .andExpect(jsonPath("$.participantCount").value(1))
                .andExpect(jsonPath("$.availableSpots").value(0))
                .andExpect(jsonPath("$.viewerStatus").value("NONE"));
        mockMvc.perform(get("/v1/matches/{id}", matchId)
                        .header("Authorization", bearer(rejected.tokens())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.viewerStatus").value("OFFERED"))
                .andExpect(jsonPath("$.offerExpiresAt").isNotEmpty())
                .andExpect(jsonPath("$.participantCount").value(1))
                .andExpect(jsonPath("$.availableSpots").value(0));
        mockMvc.perform(get("/v1/search")
                        .param("q", title)
                        .param("type", "MATCH")
                        .header("Authorization", bearer(rejected.tokens())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].availableSpots").value(0));
        mockMvc.perform(post("/v1/matches/{id}/join", matchId)
                        .header("Authorization", bearer(waiting.tokens())))
                .andExpect(status().isConflict());
        mockMvc.perform(post("/v1/matches/{id}/accept-offer", matchId)
                        .header("Authorization", bearer(rejected.tokens())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("FULL"))
                .andExpect(jsonPath("$.participantCount").value(2))
                .andExpect(jsonPath("$.availableSpots").value(0))
                .andExpect(jsonPath("$.viewerStatus").value("PARTICIPANT"));

        mockMvc.perform(post("/v1/matches/{id}/leave", matchId)
                        .header("Authorization", bearer(owner.tokens())))
                .andExpect(status().isConflict());
        mockMvc.perform(post("/v1/matches/{id}/cancel", matchId)
                        .header("Authorization", bearer(owner.tokens())))
                .andExpect(status().isNoContent());
        mockMvc.perform(get("/v1/matches/{id}", matchId)
                        .header("Authorization", bearer(owner.tokens())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CANCELLED"));
    }

    @Test
    void expiredWaitlistOfferAdvancesToNextPlayerAndCanBeDeclined() throws Exception {
        TestUser owner = verifiedUser();
        TestUser participant = verifiedUser();
        TestUser first = verifiedUser();
        TestUser second = verifiedUser();
        selectActivity(owner);
        selectActivity(participant);
        selectActivity(first);
        selectActivity(second);
        Instant startAt = Instant.now().plusSeconds(3600);
        MvcResult created = mockMvc.perform(post("/v1/matches")
                        .header("Authorization", bearer(owner.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(matchRequest(startAt, startAt.plusSeconds(5400), 2)))
                .andExpect(status().isCreated())
                .andReturn();
        UUID matchId = UUID.fromString(
                objectMapper.readTree(created.getResponse().getContentAsString()).get("id").asText());
        mockMvc.perform(post("/v1/matches/{id}/join", matchId)
                        .header("Authorization", bearer(participant.tokens())))
                .andExpect(status().isOk());
        mockMvc.perform(post("/v1/matches/{id}/waitlist", matchId)
                        .header("Authorization", bearer(first.tokens())))
                .andExpect(status().isOk());
        mockMvc.perform(post("/v1/matches/{id}/waitlist", matchId)
                        .header("Authorization", bearer(second.tokens())))
                .andExpect(status().isOk());
        mockMvc.perform(post("/v1/matches/{id}/leave", matchId)
                        .header("Authorization", bearer(participant.tokens())))
                .andExpect(status().isOk());

        jdbcTemplate.update("""
                UPDATE match_waitlist SET offer_expires_at = ?
                WHERE match_id = ? AND user_id = ?
                """, java.sql.Timestamp.from(Instant.now().minusSeconds(1)), matchId,
                first.registration().userId());
        mockMvc.perform(get("/v1/matches/{id}", matchId)
                        .header("Authorization", bearer(owner.tokens())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("FULL"));
        mockMvc.perform(get("/v1/matches/{id}", matchId)
                        .header("Authorization", bearer(first.tokens())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.viewerStatus").value("NONE"));
        mockMvc.perform(get("/v1/matches/{id}", matchId)
                        .header("Authorization", bearer(second.tokens())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.viewerStatus").value("OFFERED"))
                .andExpect(jsonPath("$.offerExpiresAt").isNotEmpty());
        mockMvc.perform(post("/v1/matches/{id}/decline-offer", matchId)
                        .header("Authorization", bearer(second.tokens())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("OPEN"))
                .andExpect(jsonPath("$.availableSpots").value(1))
                .andExpect(jsonPath("$.viewerStatus").value("NONE"));
    }

    @Test
    void matchInvitationRequiresFriendshipAndOnlyJoinsAfterAcceptance() throws Exception {
        TestUser owner = verifiedUser();
        TestUser invitee = verifiedUser();
        TestUser participant = verifiedUser();
        TestUser secondInvitee = verifiedUser();
        selectActivity(owner);
        selectActivity(invitee);
        selectActivity(participant);
        selectActivity(secondInvitee);
        addFriendship(owner.registration().userId(), secondInvitee.registration().userId());
        Instant startAt = Instant.now().plusSeconds(3600);
        MvcResult created = mockMvc.perform(post("/v1/matches")
                        .header("Authorization", bearer(owner.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(matchRequest(startAt, startAt.plusSeconds(5400), 2)))
                .andExpect(status().isCreated())
                .andReturn();
        UUID matchId = UUID.fromString(
                objectMapper.readTree(created.getResponse().getContentAsString()).get("id").asText());
        String invitationBody = "{\"userId\":\"" + invitee.registration().userId() + "\"}";

        mockMvc.perform(post("/v1/matches/{id}/invitations", matchId)
                        .header("Authorization", bearer(owner.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(invitationBody))
                .andExpect(status().isNotFound());
        addFriendship(owner.registration().userId(), invitee.registration().userId());
        MvcResult invitation = mockMvc.perform(post("/v1/matches/{id}/invitations", matchId)
                        .header("Authorization", bearer(owner.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(invitationBody))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("PENDING"))
                .andExpect(jsonPath("$.incoming").value(false))
                .andReturn();
        UUID invitationId = UUID.fromString(
                objectMapper.readTree(invitation.getResponse().getContentAsString()).get("id").asText());
        mockMvc.perform(post("/v1/matches/{id}/invitations", matchId)
                        .header("Authorization", bearer(owner.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(invitationBody))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").value(invitationId.toString()));
        mockMvc.perform(get("/v1/matches/invitations")
                        .header("Authorization", bearer(invitee.tokens())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].incoming").value(true))
                .andExpect(jsonPath("$[0].status").value("PENDING"));

        mockMvc.perform(post("/v1/matches/{id}/join", matchId)
                        .header("Authorization", bearer(participant.tokens())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("FULL"));
        mockMvc.perform(post("/v1/matches/invitations/{invitationId}/accept", invitationId)
                        .header("Authorization", bearer(invitee.tokens())))
                .andExpect(status().isConflict());
        mockMvc.perform(get("/v1/matches/invitations")
                        .header("Authorization", bearer(invitee.tokens())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].status").value("PENDING"));
        mockMvc.perform(post("/v1/matches/{id}/leave", matchId)
                        .header("Authorization", bearer(participant.tokens())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("OPEN"));
        mockMvc.perform(post("/v1/matches/invitations/{invitationId}/accept", invitationId)
                        .header("Authorization", bearer(invitee.tokens())))
                .andExpect(status().isNoContent());
        mockMvc.perform(get("/v1/matches/{id}", matchId)
                        .header("Authorization", bearer(owner.tokens())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("FULL"))
                .andExpect(jsonPath("$.participantCount").value(2));
        mockMvc.perform(get("/v1/matches/invitations")
                        .header("Authorization", bearer(owner.tokens())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].status").value("ACCEPTED"));

        String secondInvitationBody = "{\"userId\":\"" + secondInvitee.registration().userId() + "\"}";
        MvcResult secondInvitation = mockMvc.perform(post("/v1/matches/{id}/invitations", matchId)
                        .header("Authorization", bearer(owner.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(secondInvitationBody))
                .andExpect(status().isCreated())
                .andReturn();
        UUID secondInvitationId = UUID.fromString(
                objectMapper.readTree(secondInvitation.getResponse().getContentAsString()).get("id").asText());
        mockMvc.perform(post("/v1/matches/invitations/{invitationId}/decline", secondInvitationId)
                        .header("Authorization", bearer(secondInvitee.tokens())))
                .andExpect(status().isNoContent());
        mockMvc.perform(post("/v1/matches/{id}/invitations", matchId)
                        .header("Authorization", bearer(owner.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(secondInvitationBody))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("PENDING"));
        mockMvc.perform(post("/v1/matches/invitations/{invitationId}/cancel", secondInvitationId)
                        .header("Authorization", bearer(owner.tokens())))
                .andExpect(status().isNoContent());
        mockMvc.perform(get("/v1/matches/invitations")
                        .header("Authorization", bearer(owner.tokens())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].status").value("ACCEPTED"));
    }

    @Test
    void matchInvitationCannotBeSentAcrossABlock() throws Exception {
        TestUser owner = verifiedUser();
        TestUser invitee = verifiedUser();
        selectActivity(owner);
        addFriendship(owner.registration().userId(), invitee.registration().userId());
        Instant startAt = Instant.now().plusSeconds(3600);
        MvcResult created = mockMvc.perform(post("/v1/matches")
                        .header("Authorization", bearer(owner.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(matchRequest(startAt, startAt.plusSeconds(5400), 2)))
                .andExpect(status().isCreated())
                .andReturn();
        UUID matchId = UUID.fromString(
                objectMapper.readTree(created.getResponse().getContentAsString()).get("id").asText());
        MvcResult invitation = mockMvc.perform(post("/v1/matches/{id}/invitations", matchId)
                        .header("Authorization", bearer(owner.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"userId\":\"" + invitee.registration().userId() + "\"}"))
                .andExpect(status().isCreated())
                .andReturn();
        UUID invitationId = UUID.fromString(
                objectMapper.readTree(invitation.getResponse().getContentAsString()).get("id").asText());
        jdbcTemplate.update("INSERT INTO user_blocks (blocker_user_id, blocked_user_id) VALUES (?, ?)",
                owner.registration().userId(), invitee.registration().userId());

        mockMvc.perform(get("/v1/matches/invitations")
                        .header("Authorization", bearer(invitee.tokens())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(0)));
        mockMvc.perform(post("/v1/matches/invitations/{invitationId}/accept", invitationId)
                        .header("Authorization", bearer(invitee.tokens())))
                .andExpect(status().isNotFound());
        mockMvc.perform(post("/v1/matches/{id}/invitations", matchId)
                        .header("Authorization", bearer(owner.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"userId\":\"" + invitee.registration().userId() + "\"}"))
                .andExpect(status().isNotFound());
    }

    @Test
    void overlappingMatchWindowsAreRejectedButAdjacentAndCancelledMatchesAreAllowed() throws Exception {
        TestUser owner = verifiedUser();
        TestUser otherOwner = verifiedUser();
        TestUser participant = verifiedUser();
        selectActivity(owner);
        selectActivity(otherOwner);
        selectActivity(participant);
        Instant startAt = Instant.now().plusSeconds(3600);
        Instant endAt = startAt.plusSeconds(5400);
        UUID firstMatchId = createMatch(owner, startAt, endAt, 4);
        UUID overlappingMatchId = createMatch(otherOwner, startAt, endAt, 4);

        mockMvc.perform(post("/v1/matches")
                        .header("Authorization", bearer(owner.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(matchRequest(startAt.plusSeconds(1800), endAt.plusSeconds(1800), 4)))
                .andExpect(status().isConflict());
        assertEquals(1, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM matches WHERE owner_id = ?", Integer.class, owner.registration().userId()));

        createMatch(owner, endAt, endAt.plusSeconds(5400), 4);
        mockMvc.perform(post("/v1/matches/{id}/join", firstMatchId)
                        .header("Authorization", bearer(participant.tokens())))
                .andExpect(status().isOk());
        mockMvc.perform(post("/v1/matches/{id}/join", overlappingMatchId)
                        .header("Authorization", bearer(participant.tokens())))
                .andExpect(status().isConflict());
        mockMvc.perform(post("/v1/matches/{id}/cancel", firstMatchId)
                        .header("Authorization", bearer(owner.tokens())))
                .andExpect(status().isNoContent());
        mockMvc.perform(post("/v1/matches/{id}/join", overlappingMatchId)
                        .header("Authorization", bearer(participant.tokens())))
                .andExpect(status().isOk());
    }

    @Test
    void acceptingOverlappingMatchInvitationIsRejectedWithoutConsumingInvitation() throws Exception {
        TestUser firstOwner = verifiedUser();
        TestUser secondOwner = verifiedUser();
        TestUser invitee = verifiedUser();
        selectActivity(firstOwner);
        selectActivity(secondOwner);
        selectActivity(invitee);
        Instant startAt = Instant.now().plusSeconds(3600);
        Instant endAt = startAt.plusSeconds(5400);
        UUID firstMatchId = createMatch(firstOwner, startAt, endAt, 4);
        UUID secondMatchId = createMatch(secondOwner, startAt, endAt, 4);
        mockMvc.perform(post("/v1/matches/{id}/join", firstMatchId)
                        .header("Authorization", bearer(invitee.tokens())))
                .andExpect(status().isOk());
        addFriendship(secondOwner.registration().userId(), invitee.registration().userId());
        MvcResult invitation = mockMvc.perform(post("/v1/matches/{id}/invitations", secondMatchId)
                        .header("Authorization", bearer(secondOwner.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"userId\":\"" + invitee.registration().userId() + "\"}"))
                .andExpect(status().isCreated())
                .andReturn();
        UUID invitationId = UUID.fromString(
                objectMapper.readTree(invitation.getResponse().getContentAsString()).get("id").asText());

        mockMvc.perform(post("/v1/matches/invitations/{invitationId}/accept", invitationId)
                        .header("Authorization", bearer(invitee.tokens())))
                .andExpect(status().isConflict());
        assertEquals("PENDING", jdbcTemplate.queryForObject(
                "SELECT status FROM match_invitations WHERE id = ?", String.class, invitationId));
        assertEquals(1, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM match_participants WHERE user_id = ?",
                Integer.class, invitee.registration().userId()));
    }

    @Test
    void waitlistDoesNotReserveOverlappingParticipationButAcceptingItsOfferDoes() throws Exception {
        TestUser firstOwner = verifiedUser();
        TestUser fullParticipant = verifiedUser();
        TestUser secondOwner = verifiedUser();
        TestUser offeredUser = verifiedUser();
        selectActivity(firstOwner);
        selectActivity(fullParticipant);
        selectActivity(secondOwner);
        selectActivity(offeredUser);
        Instant startAt = Instant.now().plusSeconds(3600);
        Instant endAt = startAt.plusSeconds(5400);
        UUID fullMatchId = createMatch(firstOwner, startAt, endAt, 2);
        UUID otherMatchId = createMatch(secondOwner, startAt, endAt, 2);
        mockMvc.perform(post("/v1/matches/{id}/join", fullMatchId)
                        .header("Authorization", bearer(fullParticipant.tokens())))
                .andExpect(status().isOk());
        mockMvc.perform(post("/v1/matches/{id}/join", otherMatchId)
                        .header("Authorization", bearer(offeredUser.tokens())))
                .andExpect(status().isOk());
        mockMvc.perform(post("/v1/matches/{id}/waitlist", fullMatchId)
                        .header("Authorization", bearer(offeredUser.tokens())))
                .andExpect(status().isOk());
        mockMvc.perform(post("/v1/matches/{id}/leave", fullMatchId)
                        .header("Authorization", bearer(fullParticipant.tokens())))
                .andExpect(status().isOk());

        mockMvc.perform(post("/v1/matches/{id}/accept-offer", fullMatchId)
                        .header("Authorization", bearer(offeredUser.tokens())))
                .andExpect(status().isConflict());
        mockMvc.perform(get("/v1/matches/{id}", fullMatchId)
                        .header("Authorization", bearer(offeredUser.tokens())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.viewerStatus").value("OFFERED"));
    }

    @Test
    void concurrentJoinsIntoOverlappingMatchesAllowOnlyOneParticipation() throws Exception {
        TestUser firstOwner = verifiedUser();
        TestUser secondOwner = verifiedUser();
        TestUser participant = verifiedUser();
        selectActivity(firstOwner);
        selectActivity(secondOwner);
        selectActivity(participant);
        Instant startAt = Instant.now().plusSeconds(3600);
        Instant endAt = startAt.plusSeconds(5400);
        UUID firstMatchId = createMatch(firstOwner, startAt, endAt, 4);
        UUID secondMatchId = createMatch(secondOwner, startAt, endAt, 4);

        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch start = new CountDownLatch(1);
        ExecutorService executor = Executors.newFixedThreadPool(2);
        try {
            Future<Integer> firstStatus = executor.submit(
                    () -> joinAtStart(participant, firstMatchId, ready, start));
            Future<Integer> secondStatus = executor.submit(
                    () -> joinAtStart(participant, secondMatchId, ready, start));
            assertTrue(ready.await(10, TimeUnit.SECONDS));
            start.countDown();
            int one = firstStatus.get(10, TimeUnit.SECONDS);
            int two = secondStatus.get(10, TimeUnit.SECONDS);
            assertEquals(1, (one == 200 ? 1 : 0) + (two == 200 ? 1 : 0));
            assertEquals(1, (one == 409 ? 1 : 0) + (two == 409 ? 1 : 0));
        } finally {
            executor.shutdownNow();
        }
        assertEquals(1, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM match_participants WHERE user_id = ?",
                Integer.class, participant.registration().userId()));
    }

    @Test
    void concurrentJoinRequestsCannotExceedMatchCapacity() throws Exception {
        TestUser owner = verifiedUser();
        TestUser first = verifiedUser();
        TestUser second = verifiedUser();
        selectActivity(owner);
        selectActivity(first);
        selectActivity(second);
        Instant startAt = Instant.now().plusSeconds(3600);
        MvcResult created = mockMvc.perform(post("/v1/matches")
                        .header("Authorization", bearer(owner.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(matchRequest(startAt, startAt.plusSeconds(5400), 2)))
                .andExpect(status().isCreated())
                .andReturn();
        UUID matchId = UUID.fromString(
                objectMapper.readTree(created.getResponse().getContentAsString()).get("id").asText());

        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch start = new CountDownLatch(1);
        ExecutorService executor = Executors.newFixedThreadPool(2);
        try {
            Future<Integer> firstStatus = executor.submit(() -> joinAtStart(first, matchId, ready, start));
            Future<Integer> secondStatus = executor.submit(() -> joinAtStart(second, matchId, ready, start));
            assertTrue(ready.await(10, TimeUnit.SECONDS));
            start.countDown();
            int one = firstStatus.get(10, TimeUnit.SECONDS);
            int two = secondStatus.get(10, TimeUnit.SECONDS);
            assertEquals(1, (one == 200 ? 1 : 0) + (two == 200 ? 1 : 0));
            assertEquals(1, (one == 409 ? 1 : 0) + (two == 409 ? 1 : 0));
        } finally {
            executor.shutdownNow();
        }

        mockMvc.perform(get("/v1/matches/{id}", matchId)
                        .header("Authorization", bearer(owner.tokens())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("FULL"))
                .andExpect(jsonPath("$.participantCount").value(2))
                .andExpect(jsonPath("$.availableSpots").value(0));
    }

    @Test
    void signedInPlayersCanReadTheRosterOfAVisibleMatchWithoutAttendanceOrBlockedPlayers() throws Exception {
        TestUser owner = verifiedUser();
        TestUser joined = verifiedUser();
        TestUser viewer = verifiedUser();
        TestUser blockedByViewer = verifiedUser();
        TestUser privatePlayer = verifiedUser();
        for (TestUser user : new TestUser[] {owner, joined, viewer, blockedByViewer, privatePlayer}) {
            selectActivity(user);
        }
        Instant startAt = Instant.now().plusSeconds(3600);
        MvcResult created = mockMvc.perform(post("/v1/matches")
                        .header("Authorization", bearer(owner.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(matchRequest(startAt, startAt.plusSeconds(5400), 6,
                                "roster" + UUID.randomUUID().toString().replace("-", "").substring(0, 8))))
                .andExpect(status().isCreated())
                .andReturn();
        UUID matchId = UUID.fromString(
                objectMapper.readTree(created.getResponse().getContentAsString()).get("id").asText());
        for (TestUser user : new TestUser[] {joined, blockedByViewer, privatePlayer}) {
            mockMvc.perform(post("/v1/matches/{id}/join", matchId)
                            .header("Authorization", bearer(user.tokens())))
                    .andExpect(status().isOk());
        }
        jdbcTemplate.update("""
                UPDATE match_participants SET checked_in_at = CURRENT_TIMESTAMP, checked_in_by = ?
                WHERE match_id = ?
                """, owner.registration().userId(), matchId);
        jdbcTemplate.update("INSERT INTO user_blocks (blocker_user_id, blocked_user_id) VALUES (?, ?)",
                viewer.registration().userId(), blockedByViewer.registration().userId());
        jdbcTemplate.update("UPDATE player_profiles SET visibility = 'PRIVATE' WHERE user_id = ?",
                privatePlayer.registration().userId());

        mockMvc.perform(get("/v1/matches/{id}/participants", matchId)
                        .header("Authorization", bearer(viewer.tokens())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.userId == '%s')]".formatted(joined.registration().userId()), hasSize(1)))
                .andExpect(jsonPath("$[?(@.userId == '%s')]".formatted(owner.registration().userId()), hasSize(1)))
                .andExpect(jsonPath("$[?(@.userId == '%s')]".formatted(blockedByViewer.registration().userId()),
                        hasSize(0)))
                .andExpect(jsonPath("$[?(@.userId == '%s')]".formatted(privatePlayer.registration().userId()),
                        hasSize(0)))
                .andExpect(jsonPath("$[?(@.checkedInAt != null)]", hasSize(0)));

        // A joined player sees their own row even though nobody else can see the match any more.
        mockMvc.perform(post("/v1/matches/{id}/join", matchId)
                        .header("Authorization", bearer(viewer.tokens())))
                .andExpect(status().isOk());
        mockMvc.perform(get("/v1/matches/{id}/participants", matchId)
                        .header("Authorization", bearer(viewer.tokens())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.userId == '%s')]".formatted(viewer.registration().userId()), hasSize(1)));

        // A user blocked with the owner cannot read the roster, and neither can an unauthenticated caller.
        jdbcTemplate.update("INSERT INTO user_blocks (blocker_user_id, blocked_user_id) VALUES (?, ?)",
                owner.registration().userId(), privatePlayer.registration().userId());
        TestUser outsider = verifiedUser();
        jdbcTemplate.update("INSERT INTO user_blocks (blocker_user_id, blocked_user_id) VALUES (?, ?)",
                owner.registration().userId(), outsider.registration().userId());
        mockMvc.perform(get("/v1/matches/{id}/participants", matchId)
                        .header("Authorization", bearer(outsider.tokens())))
                .andExpect(status().isNotFound());
        mockMvc.perform(get("/v1/matches/{id}/participants", matchId))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void discoveryHidesPrivateProfilesAndReciprocallyBlockedOrganizers() throws Exception {
        TestUser owner = verifiedUser();
        TestUser viewer = verifiedUser();
        selectActivity(owner);
        selectActivity(viewer);
        String marker = "hidden" + UUID.randomUUID().toString().replace("-", "").substring(0, 8);
        Instant startAt = Instant.now().plusSeconds(3600);
        MvcResult created = mockMvc.perform(post("/v1/matches")
                        .header("Authorization", bearer(owner.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(matchRequest(startAt, startAt.plusSeconds(5400), 2, marker)))
                .andExpect(status().isCreated())
                .andReturn();
        UUID matchId = UUID.fromString(
                objectMapper.readTree(created.getResponse().getContentAsString()).get("id").asText());
        jdbcTemplate.update("UPDATE player_profiles SET visibility = 'PRIVATE' WHERE user_id = ?",
                owner.registration().userId());

        mockMvc.perform(get("/v1/matches")
                        .param("q", marker)
                        .header("Authorization", bearer(viewer.tokens())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(0)));
        mockMvc.perform(get("/v1/matches/{id}", matchId)
                        .header("Authorization", bearer(viewer.tokens())))
                .andExpect(status().isNotFound());

        jdbcTemplate.update("UPDATE player_profiles SET visibility = 'PUBLIC' WHERE user_id = ?",
                owner.registration().userId());
        jdbcTemplate.update("INSERT INTO user_blocks (blocker_user_id, blocked_user_id) VALUES (?, ?)",
                viewer.registration().userId(), owner.registration().userId());
        mockMvc.perform(get("/v1/matches")
                        .param("q", marker)
                        .header("Authorization", bearer(viewer.tokens())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(0)));
        mockMvc.perform(post("/v1/matches/{id}/join", matchId)
                        .header("Authorization", bearer(viewer.tokens())))
                .andExpect(status().isNotFound());
    }

    @Test
    void casualMatchResultIsOwnerOnlyAfterEndVisibleToParticipantsAndDoesNotChangeRank() throws Exception {
        TestUser owner = verifiedUser();
        TestUser participant = verifiedUser();
        TestUser outsider = verifiedUser();
        selectActivity(owner);
        selectActivity(participant);
        selectActivity(outsider);
        Instant startAt = Instant.now().plusSeconds(3600);
        MvcResult created = mockMvc.perform(post("/v1/matches")
                        .header("Authorization", bearer(owner.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(matchRequest(startAt, startAt.plusSeconds(5400), 2)))
                .andExpect(status().isCreated())
                .andReturn();
        UUID matchId = UUID.fromString(
                objectMapper.readTree(created.getResponse().getContentAsString()).get("id").asText());
        UUID ownerId = owner.registration().userId();
        mockMvc.perform(post("/v1/matches/{id}/join", matchId)
                        .header("Authorization", bearer(participant.tokens())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.viewerStatus").value("PARTICIPANT"));

        jdbcTemplate.update("""
                INSERT INTO player_activity_ranks
                    (user_id, activity_slug, rank_code, score, verified_at, source, updated_at)
                VALUES (?, ?, 'GOLD_I', 1200, CURRENT_TIMESTAMP, 'ADMIN', CURRENT_TIMESTAMP)
                """, ownerId, ACTIVITY);
        mockMvc.perform(post("/v1/matches/{id}/result", matchId)
                        .header("Authorization", bearer(owner.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"resultText\":\"2-1\"}"))
                .andExpect(status().isConflict());
        mockMvc.perform(post("/v1/matches/{id}/result", matchId)
                        .header("Authorization", bearer(participant.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"resultText\":\"2-1\"}"))
                .andExpect(status().isNotFound());

        Instant endAt = Instant.now().minusSeconds(30);
        jdbcTemplate.update("UPDATE matches SET start_at = ?, end_at = ? WHERE id = ?",
                java.sql.Timestamp.from(endAt.minusSeconds(5400)), java.sql.Timestamp.from(endAt), matchId);
        mockMvc.perform(post("/v1/matches/{id}/result", matchId)
                        .header("Authorization", bearer(owner.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"resultText\":\"  2-1  \"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.matchId").value(matchId.toString()))
                .andExpect(jsonPath("$.resultText").value("2-1"))
                .andExpect(jsonPath("$.submittedBy").value(ownerId.toString()));
        mockMvc.perform(post("/v1/matches/{id}/result", matchId)
                        .header("Authorization", bearer(owner.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"resultText\":\"3-0\"}"))
                .andExpect(status().isConflict());
        mockMvc.perform(get("/v1/matches/{id}/result", matchId)
                        .header("Authorization", bearer(participant.tokens())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.resultText").value("2-1"));
        mockMvc.perform(get("/v1/matches")
                        .param("q", "Casual evening")
                        .header("Authorization", bearer(participant.tokens())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.id == '%s')].resultText".formatted(matchId), contains("2-1")));
        mockMvc.perform(get("/v1/matches/{id}/result", matchId)
                        .header("Authorization", bearer(outsider.tokens())))
                .andExpect(status().isNotFound());
        jdbcTemplate.update("INSERT INTO user_blocks (blocker_user_id, blocked_user_id) VALUES (?, ?)",
                participant.registration().userId(), ownerId);
        mockMvc.perform(get("/v1/matches/{id}/result", matchId)
                        .header("Authorization", bearer(participant.tokens())))
                .andExpect(status().isNotFound());
        assertEquals(1200, jdbcTemplate.queryForObject(
                "SELECT score FROM player_activity_ranks WHERE user_id = ? AND activity_slug = ?",
                Integer.class, ownerId, ACTIVITY));

        Instant cancelledStart = Instant.now().plusSeconds(3600);
        MvcResult cancelled = mockMvc.perform(post("/v1/matches")
                        .header("Authorization", bearer(owner.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(matchRequest(cancelledStart, cancelledStart.plusSeconds(5400), 2)))
                .andExpect(status().isCreated())
                .andReturn();
        UUID cancelledMatchId = UUID.fromString(
                objectMapper.readTree(cancelled.getResponse().getContentAsString()).get("id").asText());
        mockMvc.perform(post("/v1/matches/{id}/cancel", cancelledMatchId)
                        .header("Authorization", bearer(owner.tokens())))
                .andExpect(status().isNoContent());
        Instant cancelledEnd = Instant.now().minusSeconds(30);
        jdbcTemplate.update("UPDATE matches SET start_at = ?, end_at = ? WHERE id = ?",
                java.sql.Timestamp.from(cancelledEnd.minusSeconds(5400)),
                java.sql.Timestamp.from(cancelledEnd), cancelledMatchId);
        mockMvc.perform(post("/v1/matches/{id}/result", cancelledMatchId)
                        .header("Authorization", bearer(owner.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"resultText\":\"2-1\"}"))
                .andExpect(status().isConflict());
    }

    private int joinAtStart(
            TestUser user, UUID matchId, CountDownLatch ready, CountDownLatch start) throws Exception {
        ready.countDown();
        if (!start.await(10, TimeUnit.SECONDS)) {
            throw new IllegalStateException("Concurrent join test did not start");
        }
        return mockMvc.perform(post("/v1/matches/{id}/join", matchId)
                        .header("Authorization", bearer(user.tokens())))
                .andReturn()
                .getResponse()
                .getStatus();
    }

    private String matchRequest(Instant startAt, Instant endAt, int maxPlayers) {
        return matchRequest(startAt, endAt, maxPlayers, "Casual evening");
    }

    private UUID createMatch(TestUser owner, Instant startAt, Instant endAt, int maxPlayers) throws Exception {
        MvcResult created = mockMvc.perform(post("/v1/matches")
                        .header("Authorization", bearer(owner.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(matchRequest(startAt, endAt, maxPlayers)))
                .andExpect(status().isCreated())
                .andReturn();
        return UUID.fromString(
                objectMapper.readTree(created.getResponse().getContentAsString()).get("id").asText());
    }

    private String matchRequest(Instant startAt, Instant endAt, int maxPlayers, String title) {
        return """
                {
                  "activitySlug":"%s",
                  "title":"%s",
                  "description":"Looking for players",
                  "startAt":"%s",
                  "endAt":"%s",
                  "maxPlayers":%d
                }
                """.formatted(ACTIVITY, title, startAt, endAt, maxPlayers);
    }

    private void selectActivity(TestUser user) throws Exception {
        mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put("/v1/me/activities")
                        .header("Authorization", bearer(user.tokens()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"activitySlugs\":[\"" + ACTIVITY + "\"]}"))
                .andExpect(status().isOk());
    }

    private void addFriendship(UUID first, UUID second) {
        UUID low = first.compareTo(second) < 0 ? first : second;
        UUID high = first.compareTo(second) < 0 ? second : first;
        jdbcTemplate.update("INSERT INTO friendships (low_user_id, high_user_id) VALUES (?, ?)", low, high);
    }

    private TestUser verifiedUser() throws Exception {
        String username = "match_" + UUID.randomUUID().toString().substring(0, 8);
        String email = username + "@example.test";
        String request = """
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
                        .content(request))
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
                objectMapper.readValue(registrationResult.getResponse().getContentAsString(), RegistrationResponse.class),
                objectMapper.readValue(loginResult.getResponse().getContentAsString(), TokenResponse.class));
    }

    private static String bearer(TokenResponse tokens) {
        return "Bearer " + tokens.accessToken();
    }

    private record TestUser(RegistrationResponse registration, TokenResponse tokens) {
    }
}
