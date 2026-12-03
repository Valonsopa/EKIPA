package app.ekipa.api.rating;

import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Applies a verified result to team and player ratings and writes the audit trail (AC-14).
 *
 * <p>Callers lock the activity's active season row first ({@link #lockActiveSeason}); every rating change of
 * that activity therefore runs one after another, so no update is lost. The {@code rating_changes} unique
 * constraint (result, subject) is the second guard: one result can never change a rating twice.
 */
@Service
public class RatingService {
    private final JdbcTemplate jdbcTemplate;
    private final Clock clock;

    public RatingService(JdbcTemplate jdbcTemplate, Clock clock) {
        this.jdbcTemplate = jdbcTemplate;
        this.clock = clock;
    }

    /** The active season of an activity as the rating rules need it. */
    public record ActiveSeason(UUID id, String activitySlug, int baseRating) {}

    /** What one result changed. */
    public record AppliedResult(UUID seasonId, int homeTeamDelta, int awayTeamDelta, int playersChanged) {}

    /**
     * Locks the activity's active season row until the transaction ends. Empty when the activity has no active
     * season. The query runs twice at most: if a season change committed while this transaction waited for the
     * lock, the second query sees the new season.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public Optional<ActiveSeason> lockActiveSeason(String activitySlug) {
        for (int attempt = 0; attempt < 2; attempt++) {
            List<ActiveSeason> found = jdbcTemplate.query("""
                    SELECT id, activity_slug, base_rating FROM seasons
                    WHERE active_activity_slug = ? FOR UPDATE
                    """, (rs, row) -> new ActiveSeason(
                    rs.getObject("id", UUID.class), rs.getString("activity_slug"), rs.getInt("base_rating")),
                    activitySlug);
            if (!found.isEmpty()) {
                return Optional.of(found.get(0));
            }
        }
        return Optional.empty();
    }

    /**
     * Changes the ratings of both teams and of every current member of both teams, once, for this result.
     * The caller holds the season lock and has checked that the result was not applied before.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public AppliedResult applyResult(
            ActiveSeason season, UUID resultId, UUID homeTeamId, UUID awayTeamId, int homeScore, int awayScore) {
        Instant now = clock.instant();
        EloRating.Outcome homeOutcome = EloRating.Outcome.of(homeScore, awayScore);
        EloRating.Outcome awayOutcome = homeOutcome.opposite();

        int homeRating = rating(season, SubjectType.TEAM, homeTeamId);
        int awayRating = rating(season, SubjectType.TEAM, awayTeamId);
        int homeDelta = EloRating.delta(homeRating, awayRating, homeOutcome);
        record(season, SubjectType.TEAM, homeTeamId, resultId, homeRating, homeRating + homeDelta, homeOutcome, now);
        record(season, SubjectType.TEAM, awayTeamId, resultId, awayRating, awayRating - homeDelta, awayOutcome, now);

        // Players: the members of each team when the result is verified. AC-02 allows one official team per
        // activity, so nobody is on both sides; a set keeps it safe anyway.
        Set<UUID> homePlayers = new LinkedHashSet<>(members(homeTeamId));
        Set<UUID> awayPlayers = new LinkedHashSet<>(members(awayTeamId));
        awayPlayers.removeAll(homePlayers);
        Map<UUID, Integer> homeRatings = ratings(season, homePlayers);
        Map<UUID, Integer> awayRatings = ratings(season, awayPlayers);
        int homeAverage = average(homeRatings, season.baseRating());
        int awayAverage = average(awayRatings, season.baseRating());
        for (Map.Entry<UUID, Integer> player : homeRatings.entrySet()) {
            int delta = EloRating.delta(player.getValue(), awayAverage, homeOutcome);
            record(season, SubjectType.PLAYER, player.getKey(), resultId, player.getValue(),
                    EloRating.apply(player.getValue(), delta), homeOutcome, now);
        }
        for (Map.Entry<UUID, Integer> player : awayRatings.entrySet()) {
            int delta = EloRating.delta(player.getValue(), homeAverage, awayOutcome);
            record(season, SubjectType.PLAYER, player.getKey(), resultId, player.getValue(),
                    EloRating.apply(player.getValue(), delta), awayOutcome, now);
        }
        return new AppliedResult(season.id(), homeDelta, -homeDelta, homeRatings.size() + awayRatings.size());
    }

    /** The current rating in a season, or the season's base rating when there is none yet. */
    public int rating(ActiveSeason season, SubjectType type, UUID subjectId) {
        return rating(season.id(), season.baseRating(), type, subjectId);
    }

    public int rating(UUID seasonId, int baseRating, SubjectType type, UUID subjectId) {
        List<Integer> found = jdbcTemplate.queryForList("""
                SELECT rating FROM competitor_ratings WHERE season_id = ? AND subject_type = ? AND subject_id = ?
                """, Integer.class, seasonId, type.name(), subjectId);
        return found.isEmpty() ? baseRating : found.get(0);
    }

    private Map<UUID, Integer> ratings(ActiveSeason season, Set<UUID> players) {
        Map<UUID, Integer> ratings = new LinkedHashMap<>();
        for (UUID player : players) {
            ratings.put(player, rating(season, SubjectType.PLAYER, player));
        }
        return ratings;
    }

    private static int average(Map<UUID, Integer> ratings, int fallback) {
        if (ratings.isEmpty()) {
            return fallback;
        }
        long sum = 0;
        for (int value : ratings.values()) {
            sum += value;
        }
        return (int) Math.round((double) sum / ratings.size());
    }

    private List<UUID> members(UUID teamId) {
        return new ArrayList<>(jdbcTemplate.queryForList(
                "SELECT user_id FROM official_team_memberships WHERE team_id = ? ORDER BY user_id",
                UUID.class, teamId));
    }

    private void record(ActiveSeason season, SubjectType type, UUID subjectId, UUID resultId,
            int before, int after, EloRating.Outcome outcome, Instant now) {
        int bounded = Math.max(EloRating.MIN_RATING, after);
        jdbcTemplate.update("""
                INSERT INTO rating_changes
                    (id, season_id, subject_type, subject_id, reason, result_id, rating_before, rating_after, created_at)
                VALUES (?, ?, ?, ?, 'MATCH_RESULT', ?, ?, ?, ?)
                """, UUID.randomUUID(), season.id(), type.name(), subjectId, resultId, before, bounded,
                Timestamp.from(now));
        int win = outcome == EloRating.Outcome.WIN ? 1 : 0;
        int draw = outcome == EloRating.Outcome.DRAW ? 1 : 0;
        int loss = outcome == EloRating.Outcome.LOSS ? 1 : 0;
        int updated = jdbcTemplate.update("""
                UPDATE competitor_ratings
                SET rating = ?, games_played = games_played + 1, wins = wins + ?, draws = draws + ?,
                    losses = losses + ?, updated_at = ?
                WHERE season_id = ? AND subject_type = ? AND subject_id = ?
                """, bounded, win, draw, loss, Timestamp.from(now), season.id(), type.name(), subjectId);
        if (updated == 0) {
            jdbcTemplate.update("""
                    INSERT INTO competitor_ratings
                        (season_id, subject_type, subject_id, rating, games_played, wins, draws, losses, updated_at)
                    VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?)
                    """, season.id(), type.name(), subjectId, bounded, win, draw, loss, Timestamp.from(now));
        }
    }
}
