package app.ekipa.api.tournament;

import app.ekipa.api.error.ApiException;
import app.ekipa.api.error.ErrorCode;
import app.ekipa.api.rating.RatingService;
import app.ekipa.api.tournament.TournamentQueries.DisputeRow;
import app.ekipa.api.tournament.TournamentQueries.FixtureRow;
import app.ekipa.api.tournament.TournamentQueries.ResultRow;
import app.ekipa.api.tournament.TournamentQueries.TournamentRow;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Ranked fixture results, referees and disputes (AC-14, AC-15, AC-17).
 *
 * <ul>
 *   <li>Submit: the assigned referee, the organiser or an owner/captain of either team. Everybody else, including a
 *       referee assigned to another fixture, gets 403 {@code FIXTURE_OFFICIALS_ONLY}.</li>
 *   <li>Confirm: only the assigned referee or the organiser, and never someone who plays for either team.
 *       Confirming verifies the result and changes ratings, once: a repeated or parallel confirmation finds the
 *       result already VERIFIED and changes nothing.</li>
 *   <li>Dispute: an owner/captain of either team, while the result waits for confirmation. A disputed result cannot
 *       be confirmed and changes no rating until the dispute is RESOLVED.</li>
 * </ul>
 *
 * <p>Exactly once: every call locks the tournament row first, so all changes to one tournament's results run one
 * after another and each sees the previous one's outcome. The unique constraints on {@code fixture_results
 * (fixture_id)} and {@code rating_changes (result_id, subject)} are a second guard that would fail the transaction.
 */
@Service
public class FixtureResultService {
    private final JdbcTemplate jdbcTemplate;
    private final TournamentQueries queries;
    private final TournamentProgression progression;
    private final TournamentService tournamentService;
    private final RatingService ratingService;
    private final Clock clock;

    public FixtureResultService(
            JdbcTemplate jdbcTemplate,
            TournamentQueries queries,
            TournamentProgression progression,
            TournamentService tournamentService,
            RatingService ratingService,
            Clock clock) {
        this.jdbcTemplate = jdbcTemplate;
        this.queries = queries;
        this.progression = progression;
        this.tournamentService = tournamentService;
        this.ratingService = ratingService;
        this.clock = clock;
    }

    /** Submitting the same score again returns the stored result unchanged; a different score is refused. */
    @Transactional
    public FixtureResponse submit(UUID userId, UUID tournamentId, UUID fixtureId, int homeScore, int awayScore) {
        TournamentRow tournament = queries.visible(userId, tournamentId, true);
        FixtureRow fixture = queries.fixture(tournamentId, fixtureId);
        boolean official = userId.equals(fixture.refereeId())
                || tournament.organiserId().equals(userId)
                || queries.isManager(fixture.homeTeamId(), userId)
                || queries.isManager(fixture.awayTeamId(), userId);
        if (!official) {
            throw new ApiException(HttpStatus.FORBIDDEN, ErrorCode.FIXTURE_OFFICIALS_ONLY);
        }
        Optional<ResultRow> existing = queries.result(fixtureId);
        if (existing.isPresent()) {
            ResultRow result = existing.get();
            if (result.status() == ResultStatus.VERIFIED) {
                throw new ApiException(HttpStatus.CONFLICT, ErrorCode.RESULT_ALREADY_VERIFIED);
            }
            if (result.status() == ResultStatus.DISPUTED) {
                throw new ApiException(HttpStatus.CONFLICT, ErrorCode.RESULT_DISPUTED);
            }
            if (result.homeScore() != homeScore || result.awayScore() != awayScore) {
                throw new ApiException(HttpStatus.CONFLICT, ErrorCode.RESULT_ALREADY_SUBMITTED);
            }
            return tournamentService.fixtureView(userId, tournamentId, fixtureId);
        }
        if (fixture.status() != FixtureStatus.READY) {
            throw new ApiException(HttpStatus.CONFLICT, ErrorCode.FIXTURE_NOT_READY);
        }
        requireWinnerInKnockout(fixture, homeScore, awayScore);
        Instant now = clock.instant();
        jdbcTemplate.update("""
                INSERT INTO fixture_results
                    (id, fixture_id, submitted_by_user_id, home_score, away_score, status, submitted_at, updated_at)
                VALUES (?, ?, ?, ?, ?, 'SUBMITTED', ?, ?)
                """, UUID.randomUUID(), fixtureId, userId, homeScore, awayScore, Timestamp.from(now),
                Timestamp.from(now));
        return tournamentService.fixtureView(userId, tournamentId, fixtureId);
    }

    /** The assigned referee or the organiser verifies the submitted score; ratings change once (AC-14, AC-17). */
    @Transactional
    public FixtureResponse confirm(UUID userId, UUID tournamentId, UUID fixtureId) {
        TournamentRow tournament = queries.visible(userId, tournamentId, true);
        FixtureRow fixture = queries.fixture(tournamentId, fixtureId);
        if (!userId.equals(fixture.refereeId()) && !tournament.organiserId().equals(userId)) {
            throw new ApiException(HttpStatus.FORBIDDEN, ErrorCode.RESULT_CONFIRM_FORBIDDEN);
        }
        requireNeutral(fixture, userId);
        ResultRow result = queries.result(fixtureId)
                .orElseThrow(() -> new ApiException(HttpStatus.CONFLICT, ErrorCode.RESULT_NOT_SUBMITTED));
        switch (result.status()) {
            case VERIFIED -> {
                // Already verified (a retry or a parallel confirmation): nothing changes.
                return tournamentService.fixtureView(userId, tournamentId, fixtureId);
            }
            case DISPUTED -> throw new ApiException(HttpStatus.CONFLICT, ErrorCode.RESULT_DISPUTED);
            case SUBMITTED -> verify(tournament, fixture, result, result.homeScore(), result.awayScore(), userId);
            default -> throw new IllegalStateException("Unknown result status " + result.status());
        }
        return tournamentService.fixtureView(userId, tournamentId, fixtureId);
    }

    /** An owner or captain of either team disputes a score that is waiting for confirmation (AC-15). */
    @Transactional
    public FixtureResponse dispute(UUID userId, UUID tournamentId, UUID fixtureId, String reason) {
        queries.visible(userId, tournamentId, true);
        FixtureRow fixture = queries.fixture(tournamentId, fixtureId);
        if (!queries.isManager(fixture.homeTeamId(), userId) && !queries.isManager(fixture.awayTeamId(), userId)) {
            throw new ApiException(HttpStatus.FORBIDDEN, ErrorCode.DISPUTE_TEAMS_ONLY);
        }
        ResultRow result = queries.result(fixtureId)
                .orElseThrow(() -> new ApiException(HttpStatus.CONFLICT, ErrorCode.RESULT_NOT_SUBMITTED));
        if (result.status() == ResultStatus.VERIFIED) {
            throw new ApiException(HttpStatus.CONFLICT, ErrorCode.RESULT_ALREADY_VERIFIED);
        }
        if (queries.dispute(result.id()).isPresent()) {
            throw new ApiException(HttpStatus.CONFLICT, ErrorCode.DISPUTE_ALREADY_OPENED);
        }
        Instant now = clock.instant();
        jdbcTemplate.update("""
                INSERT INTO result_disputes (id, result_id, opened_by_user_id, reason, status, opened_at, updated_at)
                VALUES (?, ?, ?, ?, 'OPEN', ?, ?)
                """, UUID.randomUUID(), result.id(), userId, reason.trim(), Timestamp.from(now), Timestamp.from(now));
        jdbcTemplate.update("UPDATE fixture_results SET status = 'DISPUTED', updated_at = ? WHERE id = ?",
                Timestamp.from(now), result.id());
        return tournamentService.fixtureView(userId, tournamentId, fixtureId);
    }

    /** The organiser or a super admin takes the dispute into review: OPEN -> UNDER_REVIEW. */
    @Transactional
    public FixtureResponse startReview(UUID userId, UUID tournamentId, UUID fixtureId) {
        Disputed disputed = lockDispute(userId, tournamentId, fixtureId);
        move(disputed.dispute(), DisputeStatus.UNDER_REVIEW, userId, null);
        return tournamentService.fixtureView(userId, tournamentId, fixtureId);
    }

    /**
     * UNDER_REVIEW -> RESOLVED: the reviewer sets the final score, which verifies the result and changes ratings
     * once. This is the only way a disputed result reaches the ratings.
     */
    @Transactional
    public FixtureResponse resolve(UUID userId, UUID tournamentId, UUID fixtureId, int homeScore, int awayScore,
            String note) {
        Disputed disputed = lockDispute(userId, tournamentId, fixtureId);
        requireWinnerInKnockout(disputed.fixture(), homeScore, awayScore);
        move(disputed.dispute(), DisputeStatus.RESOLVED, userId, note);
        verify(disputed.tournament(), disputed.fixture(), disputed.result(), homeScore, awayScore, userId);
        return tournamentService.fixtureView(userId, tournamentId, fixtureId);
    }

    /**
     * UNDER_REVIEW -> REJECTED: the dispute is dismissed and nothing about ratings changes. The result goes back to
     * waiting for the referee's or organiser's confirmation (PROPOSED). A result can only be disputed once.
     */
    @Transactional
    public FixtureResponse reject(UUID userId, UUID tournamentId, UUID fixtureId, String note) {
        Disputed disputed = lockDispute(userId, tournamentId, fixtureId);
        move(disputed.dispute(), DisputeStatus.REJECTED, userId, note);
        jdbcTemplate.update("UPDATE fixture_results SET status = 'SUBMITTED', updated_at = ? WHERE id = ?",
                Timestamp.from(clock.instant()), disputed.result().id());
        return tournamentService.fixtureView(userId, tournamentId, fixtureId);
    }

    private record Disputed(TournamentRow tournament, FixtureRow fixture, ResultRow result, DisputeRow dispute) {}

    private Disputed lockDispute(UUID userId, UUID tournamentId, UUID fixtureId) {
        TournamentRow tournament = queries.visible(userId, tournamentId, true);
        if (!tournament.organiserId().equals(userId) && !queries.isSuperAdmin(userId)) {
            throw new ApiException(HttpStatus.FORBIDDEN, ErrorCode.TOURNAMENT_ORGANISER_ONLY);
        }
        FixtureRow fixture = queries.fixture(tournamentId, fixtureId);
        requireNeutral(fixture, userId);
        ResultRow result = queries.result(fixtureId)
                .orElseThrow(() -> new ApiException(HttpStatus.CONFLICT, ErrorCode.RESULT_NOT_SUBMITTED));
        DisputeRow dispute = queries.dispute(result.id())
                .orElseThrow(() -> new ApiException(HttpStatus.CONFLICT, ErrorCode.DISPUTE_INVALID_TRANSITION));
        return new Disputed(tournament, fixture, result, dispute);
    }

    private void move(DisputeRow dispute, DisputeStatus next, UUID reviewerId, String note) {
        if (!dispute.status().canMoveTo(next)) {
            throw new ApiException(HttpStatus.CONFLICT, ErrorCode.DISPUTE_INVALID_TRANSITION);
        }
        Instant now = clock.instant();
        boolean closing = next == DisputeStatus.RESOLVED || next == DisputeStatus.REJECTED;
        jdbcTemplate.update("""
                UPDATE result_disputes
                SET status = ?, reviewer_user_id = ?, resolution_note = ?,
                    updated_at = ?, closed_at = ?
                WHERE id = ? AND status = ?
                """, next.name(), reviewerId, trimToNull(note), Timestamp.from(now),
                closing ? Timestamp.from(now) : null, dispute.id(), dispute.status().name());
    }

    /**
     * Verifies a result and applies it: ratings for the season active now (locked, so seasons and other results of
     * the activity wait), then the fixture and the bracket. The caller holds the tournament lock and has checked
     * that the result is not verified yet.
     */
    private void verify(TournamentRow tournament, FixtureRow fixture, ResultRow result, int homeScore, int awayScore,
            UUID verifierId) {
        RatingService.ActiveSeason season = ratingService.lockActiveSeason(tournament.activitySlug())
                .orElseThrow(() -> new ApiException(HttpStatus.CONFLICT, ErrorCode.NO_ACTIVE_SEASON));
        Instant now = clock.instant();
        int updated = jdbcTemplate.update("""
                UPDATE fixture_results
                SET status = 'VERIFIED', home_score = ?, away_score = ?, verified_by_user_id = ?, verified_at = ?,
                    season_id = ?, updated_at = ?
                WHERE id = ? AND status <> 'VERIFIED'
                """, homeScore, awayScore, verifierId, Timestamp.from(now), season.id(), Timestamp.from(now),
                result.id());
        if (updated != 1) {
            throw new IllegalStateException("Result " + result.id() + " was verified concurrently");
        }
        ratingService.applyResult(season, result.id(), fixture.homeTeamId(), fixture.awayTeamId(), homeScore,
                awayScore);
        progression.completeFixture(tournament, fixture, homeScore, awayScore, now);
    }

    /**
     * Whoever verifies a result or decides its dispute must not play for either team. Checked at the moment of
     * the decision, so it also covers a referee assigned to a fixture whose teams were not known yet, or who
     * joined one of the teams later. A conflicted organiser can ask a neutral referee or a super admin instead.
     */
    private void requireNeutral(FixtureRow fixture, UUID userId) {
        if (queries.isMember(fixture.homeTeamId(), userId) || queries.isMember(fixture.awayTeamId(), userId)) {
            throw new ApiException(HttpStatus.FORBIDDEN, ErrorCode.OFFICIAL_PLAYS_IN_FIXTURE);
        }
    }

    private static void requireWinnerInKnockout(FixtureRow fixture, int homeScore, int awayScore) {
        if (fixture.stage() == FixtureStage.KNOCKOUT && homeScore == awayScore) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, ErrorCode.KNOCKOUT_DRAW_NOT_ALLOWED);
        }
    }

    private static String trimToNull(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
