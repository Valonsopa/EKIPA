package app.ekipa.api.teammatch;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import app.ekipa.api.support.MutableClock;
import app.ekipa.api.support.TestApi;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/**
 * Team-vs-team matches end to end (T03, AC-18): challenge, accept with roster lock, decline and cancel,
 * referee assignment, QR check-in with signed, expiring, single-use tokens, referee check-in and no-show
 * reports. Subclasses choose the database (H2 or real PostgreSQL).
 */
public abstract class TeamMatchFlowTests {
    /** Access tokens must outlive the clock jumps in these tests. */
    public static final String ACCESS_TOKEN_MINUTES = "10080";
    private static final String ACTIVITY = "football";

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private JdbcTemplate jdbcTemplate;
    @Autowired private MutableClock clock;

    private TestApi api;
    private TestApi.User homeOwner;
    private TestApi.User homePlayer;
    private TestApi.User awayOwner;
    private TestApi.User awayCaptain;
    private TestApi.User awayPlayer;
    private TestApi.User referee;
    private TestApi.User outsider;
    private UUID homeTeam;
    private UUID awayTeam;

    @BeforeEach
    void setUpTeams() throws Exception {
        clock.set(Instant.now().truncatedTo(ChronoUnit.SECONDS));
        api = new TestApi(mockMvc, objectMapper, jdbcTemplate);
        homeOwner = api.verifiedUser("tm_home");
        homePlayer = api.verifiedUser("tm_hplayer");
        awayOwner = api.verifiedUser("tm_away");
        awayCaptain = api.verifiedUser("tm_acapt");
        awayPlayer = api.verifiedUser("tm_aplayer");
        referee = api.verifiedUser("tm_ref");
        outsider = api.verifiedUser("tm_out");
        homeTeam = team(homeOwner, homePlayer);
        awayTeam = team(awayOwner, awayCaptain, awayPlayer);
        send(post("/v1/teams/{id}/members/{memberId}/role", awayTeam, awayCaptain.id()), awayOwner,
                "{\"role\":\"CAPTAIN\"}").andExpect(status().isNoContent());
    }

    @Test
    void challengeIsAcceptedByTheOtherTeamAndLocksBothRosters() throws Exception {
        Instant start = clock.instant().plus(Duration.ofDays(1));
        UUID matchId = challenge(homeOwner, homeTeam, awayTeam, start)
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("PROPOSED"))
                .andExpect(jsonPath("$.homeTeamId").value(homeTeam.toString()))
                .andExpect(jsonPath("$.awayTeamId").value(awayTeam.toString()))
                .andExpect(jsonPath("$.location").value("City park"))
                .andExpect(jsonPath("$.roster", hasSize(0)))
                .andExpect(jsonPath("$.viewerRoles[0]").value("HOME_MANAGER"))
                .andReturn().getResponse().getContentAsString().transform(this::id);

        // Both teams' members can see it; nobody else can.
        send(get("/v1/team-matches/{id}", matchId), awayPlayer).andExpect(status().isOk());
        send(get("/v1/team-matches"), awayCaptain)
                .andExpect(jsonPath("$[?(@.id == '%s')]".formatted(matchId), hasSize(1)));
        send(get("/v1/team-matches/{id}", matchId), outsider).andExpect(status().isNotFound());
        send(get("/v1/team-matches"), outsider)
                .andExpect(jsonPath("$[?(@.id == '%s')]".formatted(matchId), hasSize(0)));

        // Only an owner or captain of the challenged team can answer.
        send(post("/v1/team-matches/{id}/accept", matchId), awayPlayer).andExpect(status().isForbidden());
        send(post("/v1/team-matches/{id}/accept", matchId), homeOwner).andExpect(status().isForbidden());
        send(post("/v1/team-matches/{id}/accept", matchId), outsider).andExpect(status().isNotFound());
        send(post("/v1/team-matches/{id}/accept", matchId), awayCaptain)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CONFIRMED"))
                .andExpect(jsonPath("$.rosterLockedAt").isNotEmpty())
                .andExpect(jsonPath("$.roster", hasSize(5)))
                .andExpect(jsonPath("$.roster[?(@.teamId == '%s')]".formatted(homeTeam), hasSize(2)))
                .andExpect(jsonPath("$.roster[?(@.teamId == '%s')]".formatted(awayTeam), hasSize(3)))
                .andExpect(jsonPath("$.viewerRoles", hasSize(2)));
        send(post("/v1/team-matches/{id}/accept", matchId), awayOwner).andExpect(status().isConflict());
        assertThat(count("SELECT COUNT(*) FROM team_match_roster WHERE team_match_id = ?", matchId)).isEqualTo(5);

        // Roster lock: rostered players cannot leave or be removed until the match is over.
        send(post("/v1/teams/{id}/leave", homeTeam), homePlayer)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("TEAM_ROSTER_LOCKED"));
        send(org.springframework.test.web.servlet.request.MockMvcRequestBuilders
                        .delete("/v1/teams/{id}/members/{memberId}", awayTeam, awayPlayer.id()), awayOwner)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("TEAM_ROSTER_LOCKED"));

        // A player who joins after the lock is a team member but not on this match's roster.
        TestApi.User lateJoiner = api.verifiedUser("tm_late");
        api.selectActivities(lateJoiner, ACTIVITY);
        api.addTeamMember(awayTeam, awayOwner, lateJoiner);
        send(get("/v1/team-matches/{id}", matchId), lateJoiner)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.roster", hasSize(5)))
                .andExpect(jsonPath("$.roster[?(@.userId == '%s')]".formatted(lateJoiner.id()), hasSize(0)))
                .andExpect(jsonPath("$.viewerRoles", hasSize(0)));
        send(post("/v1/teams/{id}/leave", awayTeam), lateJoiner).andExpect(status().isNoContent());

        // Once the match has ended the lock is released.
        clock.set(start.plus(Duration.ofHours(3)));
        send(post("/v1/teams/{id}/leave", homeTeam), homePlayer).andExpect(status().isNoContent());
    }

    @Test
    void challengeRulesRejectInvalidRequests() throws Exception {
        Instant start = clock.instant().plus(Duration.ofDays(1));
        challenge(homeOwner, homeTeam, homeTeam, start).andExpect(status().isBadRequest());
        challenge(homePlayer, homeTeam, awayTeam, start).andExpect(status().isForbidden());
        challenge(homeOwner, homeTeam, awayTeam, clock.instant().minusSeconds(60))
                .andExpect(status().isUnprocessableEntity());
        challenge(homeOwner, homeTeam, UUID.randomUUID(), start).andExpect(status().isNotFound());

        TestApi.User basketballOwner = api.verifiedUser("tm_bb");
        api.selectActivities(basketballOwner, "basketball");
        api.grantCreatorLicense(basketballOwner, "basketball");
        UUID basketballTeam = api.createTeam(basketballOwner, "basketball", "Hoops " + suffix());
        challenge(homeOwner, homeTeam, basketballTeam, start).andExpect(status().isUnprocessableEntity());

        send(post("/v1/blocks"), awayOwner, "{\"userId\":\"" + homeOwner.id() + "\"}")
                .andExpect(status().is2xxSuccessful());
        challenge(homeOwner, homeTeam, awayTeam, start).andExpect(status().isNotFound());
    }

    @Test
    void declinedAndCancelledChallengesCannotBeAccepted() throws Exception {
        Instant start = clock.instant().plus(Duration.ofDays(2));
        UUID declined = createChallenge(start);
        send(post("/v1/team-matches/{id}/decline", declined), awayPlayer).andExpect(status().isForbidden());
        send(post("/v1/team-matches/{id}/decline", declined), awayOwner)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("DECLINED"));
        send(post("/v1/team-matches/{id}/accept", declined), awayOwner).andExpect(status().isConflict());

        UUID cancelled = createChallenge(start);
        send(post("/v1/team-matches/{id}/cancel", cancelled), homePlayer).andExpect(status().isForbidden());
        send(post("/v1/team-matches/{id}/cancel", cancelled), homeOwner)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CANCELLED"));
        send(post("/v1/team-matches/{id}/accept", cancelled), awayOwner).andExpect(status().isConflict());

        // A confirmed match can be called off by either side before it starts, which releases the lock.
        UUID confirmed = createChallenge(start);
        send(post("/v1/team-matches/{id}/accept", confirmed), awayOwner).andExpect(status().isOk());
        send(post("/v1/teams/{id}/leave", awayTeam), awayPlayer).andExpect(status().isConflict());
        send(post("/v1/team-matches/{id}/cancel", confirmed), awayOwner)
                .andExpect(jsonPath("$.status").value("CANCELLED"));
        send(post("/v1/teams/{id}/leave", awayTeam), awayPlayer).andExpect(status().isNoContent());
        clock.set(start.plusSeconds(60));
        UUID late = createChallenge(start.plus(Duration.ofHours(1)));
        clock.set(start.plus(Duration.ofHours(2)));
        send(post("/v1/team-matches/{id}/accept", late), awayOwner).andExpect(status().isConflict());
    }

    @Test
    void aTeamCannotConfirmTwoOverlappingMatches() throws Exception {
        TestApi.User thirdOwner = api.verifiedUser("tm_third");
        UUID thirdTeam = team(thirdOwner);
        Instant start = clock.instant().plus(Duration.ofDays(1));
        UUID first = createChallenge(start);
        UUID second = challenge(thirdOwner, thirdTeam, awayTeam, start.plus(Duration.ofMinutes(30)))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString().transform(this::id);
        send(post("/v1/team-matches/{id}/accept", first), awayOwner).andExpect(status().isOk());
        send(post("/v1/team-matches/{id}/accept", second), awayOwner)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("TEAM_MATCH_TIME_CONFLICT"));
        UUID later = challenge(thirdOwner, thirdTeam, awayTeam, start.plus(Duration.ofHours(3)))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString().transform(this::id);
        send(post("/v1/team-matches/{id}/accept", later), awayOwner).andExpect(status().isOk());
    }

    @Test
    void refereeIsAssignedByTheHomeTeamAndMustBeNeutral() throws Exception {
        Instant start = clock.instant().plus(Duration.ofDays(1));
        UUID matchId = confirmedMatch(start);
        assignReferee(matchId, awayOwner, referee).andExpect(status().isForbidden());
        assignReferee(matchId, homeOwner, awayPlayer)
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code").value("REFEREE_CONFLICT"));
        assignReferee(matchId, homeOwner, referee)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.refereeUserId").value(referee.id().toString()))
                .andExpect(jsonPath("$.refereeUsername").value(referee.username()));
        send(get("/v1/team-matches/{id}", matchId), referee)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.viewerRoles[0]").value("REFEREE"))
                .andExpect(jsonPath("$.roster", hasSize(5)));
    }

    @Test
    void qrCheckInAcceptsOnlyFreshSignedSingleUseTokensForThisMatchAndPlayer() throws Exception {
        Instant start = clock.instant().plus(Duration.ofDays(1));
        UUID matchId = confirmedMatch(start);
        assignReferee(matchId, homeOwner, referee).andExpect(status().isOk());

        // Tokens are only issued inside the check-in window, and only to rostered players.
        send(post("/v1/team-matches/{id}/check-in-token", matchId), homePlayer)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("CHECK_IN_WINDOW_CLOSED"));
        clock.set(start.minus(Duration.ofMinutes(30)));
        send(post("/v1/team-matches/{id}/check-in-token", matchId), referee)
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("NOT_ON_ROSTER"));
        send(post("/v1/team-matches/{id}/check-in-token", matchId), outsider).andExpect(status().isNotFound());

        JsonNode issued = json(send(post("/v1/team-matches/{id}/check-in-token", matchId), homePlayer)
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.userId").value(homePlayer.id().toString()))
                .andExpect(jsonPath("$.matchId").value(matchId.toString())));
        String token = issued.get("token").asText();
        assertThat(Instant.parse(issued.get("expiresAt").asText()))
                .isEqualTo(clock.instant().plus(Duration.ofMinutes(2)));

        // Only the referee or an owner/captain of either team may scan.
        scan(matchId, outsider, token).andExpect(status().isNotFound());
        scan(matchId, awayPlayer, token)
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("NOT_MATCH_PARTICIPANT"));
        scan(matchId, referee, token)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.userId").value(homePlayer.id().toString()))
                .andExpect(jsonPath("$.checkInMethod").value("QR"))
                .andExpect(jsonPath("$.checkedInAt").isNotEmpty());
        scan(matchId, awayOwner, token)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("CHECK_IN_TOKEN_USED"));
        assertThat(jdbcTemplate.queryForObject("""
                SELECT checked_in_by FROM team_match_roster WHERE team_match_id = ? AND user_id = ?
                """, UUID.class, matchId, homePlayer.id())).isEqualTo(referee.id());

        // A changed token, a token for another match and a forged token are all invalid.
        String awayToken = json(send(post("/v1/team-matches/{id}/check-in-token", matchId), awayPlayer)
                .andExpect(status().isCreated())).get("token").asText();
        int dot = awayToken.lastIndexOf('.');
        String tampered = awayToken.substring(0, 12) + (awayToken.charAt(12) == 'A' ? 'B' : 'A')
                + awayToken.substring(13);
        scan(matchId, referee, tampered)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("CHECK_IN_TOKEN_INVALID"));
        scan(matchId, referee, awayToken.substring(0, dot) + ".AAAA")
                .andExpect(jsonPath("$.code").value("CHECK_IN_TOKEN_INVALID"));
        CheckInTokenSigner forger = new CheckInTokenSigner("a-guessed-secret-that-is-long-enough-1234", false);
        scan(matchId, referee, forger.sign(new CheckInTokenSigner.Claims(
                matchId, awayOwner.id(), UUID.randomUUID(), clock.instant().plusSeconds(60))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("CHECK_IN_TOKEN_INVALID"));

        TestApi.User otherOwner = api.verifiedUser("tm_other");
        UUID otherTeam = team(otherOwner);
        UUID otherMatch = challenge(otherOwner, otherTeam, homeTeam, start.plus(Duration.ofHours(4)))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString().transform(this::id);
        send(post("/v1/team-matches/{id}/accept", otherMatch), homeOwner).andExpect(status().isOk());
        clock.set(start.plus(Duration.ofHours(4)).minus(Duration.ofMinutes(10)));
        String otherMatchToken = json(send(post("/v1/team-matches/{id}/check-in-token", otherMatch), homeOwner)
                .andExpect(status().isCreated())).get("token").asText();
        clock.set(start.minus(Duration.ofMinutes(20)));
        scan(matchId, referee, otherMatchToken)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("CHECK_IN_TOKEN_INVALID"));

        // Expired tokens are refused; a fresh one works.
        clock.set(start.minus(Duration.ofMinutes(10)));
        String expiring = json(send(post("/v1/team-matches/{id}/check-in-token", matchId), awayPlayer)
                .andExpect(status().isCreated())).get("token").asText();
        clock.advance(Duration.ofMinutes(2));
        scan(matchId, awayOwner, expiring)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("CHECK_IN_TOKEN_EXPIRED"));
        String fresh = json(send(post("/v1/team-matches/{id}/check-in-token", matchId), awayPlayer)
                .andExpect(status().isCreated())).get("token").asText();
        scan(matchId, homeOwner, fresh).andExpect(status().isOk());

        // After the end of the match the window is closed.
        String tooLate = json(send(post("/v1/team-matches/{id}/check-in-token", matchId), awayCaptain)
                .andExpect(status().isCreated())).get("token").asText();
        clock.set(start.plus(Duration.ofHours(2)));
        scan(matchId, referee, tooLate)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("CHECK_IN_WINDOW_CLOSED"));
        send(get("/v1/team-matches/{id}", matchId), homeOwner)
                .andExpect(jsonPath("$.roster[?(@.checkedInAt != null)]", hasSize(2)));
    }

    @Test
    void onlyTheAssignedRefereeChecksPlayersInByHand() throws Exception {
        Instant start = clock.instant().plus(Duration.ofDays(1));
        UUID matchId = confirmedMatch(start);
        clock.set(start.minus(Duration.ofMinutes(5)));
        // Before being assigned, the referee has nothing to do with the match and cannot even see it.
        refereeCheckIn(matchId, referee, awayPlayer).andExpect(status().isNotFound());
        assignReferee(matchId, homeOwner, referee).andExpect(status().isOk());
        refereeCheckIn(matchId, homeOwner, awayPlayer)
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("REFEREE_NOT_ASSIGNED"));
        refereeCheckIn(matchId, outsider, awayPlayer).andExpect(status().isNotFound());
        refereeCheckIn(matchId, referee, outsider)
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code").value("NOT_ON_ROSTER"));
        String firstCheckIn = json(refereeCheckIn(matchId, referee, awayPlayer)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.checkInMethod").value("REFEREE")))
                .get("checkedInAt").asText();
        clock.advance(Duration.ofMinutes(1));
        refereeCheckIn(matchId, referee, awayPlayer)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.checkedInAt").value(firstCheckIn));
        clock.set(start.plus(Duration.ofHours(2)));
        refereeCheckIn(matchId, referee, homePlayer)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("CHECK_IN_WINDOW_CLOSED"));
    }

    @Test
    void noShowReportsComeOnlyFromMatchParticipantsAboutRosteredPlayersWhoDidNotCheckIn() throws Exception {
        Instant start = clock.instant().plus(Duration.ofDays(1));
        UUID matchId = confirmedMatch(start);
        assignReferee(matchId, homeOwner, referee).andExpect(status().isOk());
        TestApi.User lateJoiner = api.verifiedUser("tm_late");
        api.selectActivities(lateJoiner, ACTIVITY);
        api.addTeamMember(homeTeam, homeOwner, lateJoiner);

        report(matchId, homePlayer, awayPlayer)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("NO_SHOW_REPORT_WINDOW_CLOSED"));
        clock.set(start.minus(Duration.ofMinutes(5)));
        refereeCheckIn(matchId, referee, awayCaptain).andExpect(status().isOk());
        clock.set(start.plus(Duration.ofMinutes(20)));

        // AC-18: a report without match participation is rejected and nothing is stored.
        report(matchId, outsider, awayPlayer).andExpect(status().isNotFound());
        report(matchId, lateJoiner, awayPlayer)
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("NOT_MATCH_PARTICIPANT"));
        assertThat(count("SELECT COUNT(*) FROM team_match_no_show_reports WHERE team_match_id = ?", matchId))
                .isZero();

        report(matchId, homePlayer, outsider)
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code").value("NOT_ON_ROSTER"));
        report(matchId, homePlayer, awayCaptain)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("NO_SHOW_PLAYER_CHECKED_IN"));
        report(matchId, homePlayer, homePlayer).andExpect(status().isBadRequest());

        report(matchId, homePlayer, awayPlayer)
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.reporterRole").value("PARTICIPANT"))
                .andExpect(jsonPath("$.status").value("PENDING_REVIEW"))
                .andExpect(jsonPath("$.reportedUserId").value(awayPlayer.id().toString()));
        report(matchId, homePlayer, awayPlayer)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("NO_SHOW_ALREADY_REPORTED"));
        report(matchId, referee, awayPlayer)
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.reporterRole").value("REFEREE"));
        report(matchId, awayOwner, homePlayer)
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.reporterRole").value("ORGANIZER"));
        send(get("/v1/team-matches/{id}", matchId), homePlayer)
                .andExpect(jsonPath("$.roster[?(@.userId == '%s' && @.reportedByViewer == true)]"
                        .formatted(awayPlayer.id()), hasSize(1)));

        // Reports never sanction automatically: the reported player keeps their team and roster place.
        assertThat(count("SELECT COUNT(*) FROM official_team_memberships WHERE team_id = ? AND user_id = ?",
                awayTeam, awayPlayer.id())).isEqualTo(1);

        clock.set(start.plus(Duration.ofHours(2)).plus(Duration.ofHours(48)).plusSeconds(1));
        report(matchId, awayOwner, homeOwner)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("NO_SHOW_REPORT_WINDOW_CLOSED"));
        assertThat(count("SELECT COUNT(*) FROM team_match_no_show_reports WHERE team_match_id = ?", matchId))
                .isEqualTo(3);
    }

    private UUID team(TestApi.User owner, TestApi.User... members) throws Exception {
        api.selectActivities(owner, ACTIVITY);
        api.grantCreatorLicense(owner, ACTIVITY);
        UUID teamId = api.createTeam(owner, ACTIVITY, "Team " + suffix());
        for (TestApi.User member : members) {
            api.selectActivities(member, ACTIVITY);
            api.addTeamMember(teamId, owner, member);
        }
        return teamId;
    }

    private UUID createChallenge(Instant start) throws Exception {
        return challenge(homeOwner, homeTeam, awayTeam, start)
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString().transform(this::id);
    }

    private UUID confirmedMatch(Instant start) throws Exception {
        UUID matchId = createChallenge(start);
        send(post("/v1/team-matches/{id}/accept", matchId), awayOwner)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CONFIRMED"));
        return matchId;
    }

    private ResultActions challenge(TestApi.User user, UUID home, UUID away, Instant start) throws Exception {
        return send(post("/v1/team-matches"), user, """
                {"homeTeamId":"%s","awayTeamId":"%s","startAt":"%s","endAt":"%s",
                 "location":"City park","message":"Friendly 5v5"}
                """.formatted(home, away, start, start.plus(Duration.ofMinutes(90))));
    }

    private ResultActions assignReferee(UUID matchId, TestApi.User user, TestApi.User chosen) throws Exception {
        return send(put("/v1/team-matches/{id}/referee", matchId), user, "{\"userId\":\"" + chosen.id() + "\"}");
    }

    private ResultActions scan(UUID matchId, TestApi.User scanner, String token) throws Exception {
        return send(post("/v1/team-matches/{id}/check-in/qr", matchId), scanner,
                objectMapper.writeValueAsString(java.util.Map.of("token", token)));
    }

    private ResultActions refereeCheckIn(UUID matchId, TestApi.User user, TestApi.User player) throws Exception {
        return send(post("/v1/team-matches/{id}/roster/{userId}/check-in", matchId, player.id()), user);
    }

    private ResultActions report(UUID matchId, TestApi.User reporter, TestApi.User reported) throws Exception {
        return send(post("/v1/team-matches/{id}/no-show-reports", matchId), reporter,
                "{\"userId\":\"" + reported.id() + "\",\"note\":\"Did not arrive\"}");
    }

    private ResultActions send(MockHttpServletRequestBuilder request, TestApi.User user) throws Exception {
        return mockMvc.perform(request.header("Authorization", user.bearer()));
    }

    private ResultActions send(MockHttpServletRequestBuilder request, TestApi.User user, String body)
            throws Exception {
        return mockMvc.perform(request
                .header("Authorization", user.bearer())
                .contentType(MediaType.APPLICATION_JSON)
                .content(body));
    }

    private JsonNode json(ResultActions result) throws Exception {
        return objectMapper.readTree(result.andReturn().getResponse().getContentAsString());
    }

    private UUID id(String body) {
        try {
            return UUID.fromString(objectMapper.readTree(body).get("id").asText());
        } catch (Exception exception) {
            throw new IllegalStateException(exception);
        }
    }

    private int count(String sql, Object... arguments) {
        Integer count = jdbcTemplate.queryForObject(sql, Integer.class, arguments);
        return count == null ? 0 : count;
    }

    private static String suffix() {
        return UUID.randomUUID().toString().substring(0, 8);
    }
}
