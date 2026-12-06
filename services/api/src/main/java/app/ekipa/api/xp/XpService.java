package app.ekipa.api.xp;

import java.sql.Timestamp;
import java.time.Clock;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.IsoFields;
import java.time.temporal.TemporalAdjusters;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Participation XP (T17). Awarded only for verified attendance (the organiser checked the player in), once per
 * (player, event key) — the unique constraint is the guard, so parallel awards leave exactly one row. XP never touches Elo.
 * The point values are the proposed decision D8 and are configuration.
 */
@Service
public class XpService {
    private final JdbcTemplate jdbc;
    private final Clock clock;
    private final int attend;
    private final int organise;
    private final int weekly;

    public XpService(JdbcTemplate jdbc, Clock clock,
            @Value("${ekipa.xp.attend:20}") int attend,
            @Value("${ekipa.xp.organise:10}") int organise,
            @Value("${ekipa.xp.weekly-three-days:15}") int weekly) {
        this.jdbc = jdbc;
        this.clock = clock;
        this.attend = attend;
        this.organise = organise;
        this.weekly = weekly;
    }

    /** Called inside the check-in transaction. */
    @Transactional
    public void awardCheckIn(UUID matchId, UUID playerId, UUID organiserId, String activitySlug, Instant at) {
        award(playerId, "ATTEND:" + matchId, "VERIFIED_MATCH", attend, matchId, activitySlug, at);
        if (!playerId.equals(organiserId)) {
            award(organiserId, "ORGANISE:" + matchId, "ORGANISED_MATCH", organise, matchId, activitySlug, at);
        }
        weeklyBonus(playerId, activitySlug, at);
    }

    /** +bonus once per ISO week when the player has verified matches on three different days (days in the player's zone). */
    private void weeklyBonus(UUID playerId, String activitySlug, Instant at) {
        ZoneId zone = zoneOf(playerId);
        LocalDate today = at.atZone(zone).toLocalDate();
        LocalDate monday = today.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
        Instant from = monday.atStartOfDay(zone).toInstant();
        Instant to = monday.plusDays(7).atStartOfDay(zone).toInstant();
        long days = jdbc.query("""
                SELECT occurred_at FROM player_xp_events
                WHERE user_id = ? AND kind = 'VERIFIED_MATCH' AND reversed_at IS NULL AND occurred_at >= ? AND occurred_at < ?
                """, (rs, i) -> rs.getTimestamp("occurred_at").toInstant().atZone(zone).toLocalDate(),
                playerId, Timestamp.from(from), Timestamp.from(to)).stream().distinct().count();
        if (days >= 3) {
            String key = "WEEK3:" + today.get(IsoFields.WEEK_BASED_YEAR) + "-W" + today.get(IsoFields.WEEK_OF_WEEK_BASED_YEAR);
            award(playerId, key, "WEEKLY_CONSISTENCY", weekly, null, activitySlug, at);
        }
    }

    /** Returns true when a new row was written. Safe to call twice and from parallel transactions. */
    @Transactional
    public boolean award(UUID userId, String eventKey, String kind, int points, UUID matchId, String activitySlug, Instant at) {
        if (points <= 0) {
            return false;
        }
        // Serialise awards for one player (portable row lock), then insert only when the key is new. The unique
        // constraint stays as the backstop for anything that bypasses this method.
        jdbc.queryForList("SELECT user_id FROM player_profiles WHERE user_id = ? FOR UPDATE", UUID.class, userId);
        return jdbc.update("""
                INSERT INTO player_xp_events (id, user_id, event_key, kind, points, match_id, activity_slug, occurred_at)
                SELECT ?, ?, ?, ?, ?, ?, ?, ?
                WHERE NOT EXISTS (SELECT 1 FROM player_xp_events WHERE user_id = ? AND event_key = ?)
                """, UUID.randomUUID(), userId, eventKey, kind, points, matchId, activitySlug, Timestamp.from(at),
                userId, eventKey) == 1;
    }

    /** Revokes one event (confirmed fraud). The row stays for the audit trail. Returns false if already reversed or unknown. */
    @Transactional
    public boolean reverse(UUID eventId, UUID adminId, String reason) {
        return jdbc.update("""
                UPDATE player_xp_events SET reversed_at = ?, reversed_by = ?, reversed_reason = ?
                WHERE id = ? AND reversed_at IS NULL
                """, Timestamp.from(clock.instant()), adminId, reason, eventId) == 1;
    }

    private ZoneId zoneOf(UUID playerId) {
        // A player without a country has a null value, so read the list directly (a stream's findFirst rejects null).
        java.util.List<String> rows = jdbc.query("SELECT country_code FROM player_profiles WHERE user_id = ?",
                (rs, i) -> rs.getString(1), playerId);
        String country = rows.isEmpty() ? null : rows.get(0);
        if ("AL".equals(country)) {
            return ZoneId.of("Europe/Tirane");
        }
        if ("XK".equals(country)) {
            return ZoneId.of("Europe/Belgrade");
        }
        return ZoneId.of("Europe/Skopje");
    }
}
