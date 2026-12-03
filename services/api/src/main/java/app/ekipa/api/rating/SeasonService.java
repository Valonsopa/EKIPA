package app.ekipa.api.rating;

import app.ekipa.api.error.ApiException;
import app.ekipa.api.error.ErrorCode;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

/**
 * Rating seasons per activity (AC-16). Starting a season ends the active one and carries every rating into the
 * new season with {@link EloRating#carryOver}; the old season's ratings and history stay as they were. Ending a
 * season without starting a new one stops rating changes for that activity until the next season starts.
 *
 * <p>Locks: the activity row first (so two season changes of one activity queue up), then the season row,
 * which is the same lock every result verification takes ({@link RatingService#lockActiveSeason}).
 */
@Service
public class SeasonService {
    private final JdbcTemplate jdbcTemplate;
    private final Clock clock;

    public SeasonService(JdbcTemplate jdbcTemplate, Clock clock) {
        this.jdbcTemplate = jdbcTemplate;
        this.clock = clock;
    }

    @Transactional
    public SeasonResponse start(String activitySlug, String name, int carryOverPercent) {
        lockActivity(activitySlug);
        Instant now = clock.instant();
        List<SeasonResponse> active = jdbcTemplate.query("""
                SELECT * FROM seasons WHERE active_activity_slug = ? FOR UPDATE
                """, SeasonService::map, activitySlug);
        UUID previous = active.isEmpty() ? latestSeason(activitySlug) : active.get(0).id();
        if (!active.isEmpty()) {
            endLocked(previous, now);
        }
        UUID id = UUID.randomUUID();
        int base = EloRating.BASE_RATING;
        jdbcTemplate.update("""
                INSERT INTO seasons
                    (id, activity_slug, name, status, active_activity_slug, base_rating, carry_over_percent, started_at)
                VALUES (?, ?, ?, 'ACTIVE', ?, ?, ?, ?)
                """, id, activitySlug, name.trim(), activitySlug, base, carryOverPercent, Timestamp.from(now));
        if (previous != null) {
            carryRatingsOver(previous, id, base, carryOverPercent, now);
        }
        return get(id);
    }

    @Transactional
    public SeasonResponse end(UUID seasonId) {
        SeasonResponse season = find(seasonId);
        lockActivity(season.activitySlug());
        SeasonResponse locked = jdbcTemplate.query("SELECT * FROM seasons WHERE id = ? FOR UPDATE",
                SeasonService::map, seasonId).get(0);
        if (locked.status() != SeasonStatus.ACTIVE) {
            throw new ApiException(HttpStatus.CONFLICT, ErrorCode.SEASON_ALREADY_ENDED);
        }
        endLocked(seasonId, clock.instant());
        return get(seasonId);
    }

    @Transactional(readOnly = true)
    public List<SeasonResponse> list(String activitySlug) {
        return jdbcTemplate.query("""
                SELECT * FROM seasons WHERE activity_slug = ? ORDER BY season_seq DESC
                """, SeasonService::map, activitySlug);
    }

    @Transactional(readOnly = true)
    public SeasonResponse get(UUID seasonId) {
        return find(seasonId);
    }

    private SeasonResponse find(UUID seasonId) {
        return jdbcTemplate.query("SELECT * FROM seasons WHERE id = ?", SeasonService::map, seasonId)
                .stream().findFirst()
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Season not found"));
    }

    private void lockActivity(String activitySlug) {
        List<String> found = jdbcTemplate.queryForList(
                "SELECT slug FROM activities WHERE slug = ? FOR UPDATE", String.class, activitySlug);
        if (found.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Activity not found");
        }
    }

    private void endLocked(UUID seasonId, Instant now) {
        jdbcTemplate.update("""
                UPDATE seasons SET status = 'ENDED', active_activity_slug = NULL, ended_at = ? WHERE id = ?
                """, Timestamp.from(now), seasonId);
    }

    /** The most recently created season of the activity, or null when it never had one. */
    private UUID latestSeason(String activitySlug) {
        List<UUID> found = jdbcTemplate.queryForList("""
                SELECT id FROM seasons WHERE activity_slug = ? ORDER BY season_seq DESC LIMIT 1
                """, UUID.class, activitySlug);
        return found.isEmpty() ? null : found.get(0);
    }

    private void carryRatingsOver(UUID previous, UUID next, int base, int carryOverPercent, Instant now) {
        record Carried(String type, UUID subject, int rating) {}
        List<Carried> ratings = jdbcTemplate.query("""
                SELECT subject_type, subject_id, rating FROM competitor_ratings WHERE season_id = ?
                ORDER BY subject_type, subject_id
                """, (rs, row) -> new Carried(
                rs.getString("subject_type"), rs.getObject("subject_id", UUID.class), rs.getInt("rating")), previous);
        for (Carried carried : ratings) {
            int start = EloRating.carryOver(carried.rating(), base, carryOverPercent);
            jdbcTemplate.update("""
                    INSERT INTO competitor_ratings
                        (season_id, subject_type, subject_id, rating, games_played, wins, draws, losses, updated_at)
                    VALUES (?, ?, ?, ?, 0, 0, 0, 0, ?)
                    """, next, carried.type(), carried.subject(), start, Timestamp.from(now));
            jdbcTemplate.update("""
                    INSERT INTO rating_changes
                        (id, season_id, subject_type, subject_id, reason, result_id, rating_before, rating_after, created_at)
                    VALUES (?, ?, ?, ?, 'SEASON_START', NULL, ?, ?, ?)
                    """, UUID.randomUUID(), next, carried.type(), carried.subject(), carried.rating(), start,
                    Timestamp.from(now));
        }
    }

    private static SeasonResponse map(ResultSet rs, int row) throws SQLException {
        Timestamp ended = rs.getTimestamp("ended_at");
        return new SeasonResponse(
                rs.getObject("id", UUID.class),
                rs.getString("activity_slug"),
                rs.getString("name"),
                SeasonStatus.valueOf(rs.getString("status")),
                rs.getInt("base_rating"),
                rs.getInt("carry_over_percent"),
                rs.getTimestamp("started_at").toInstant(),
                ended == null ? null : ended.toInstant());
    }
}
