package app.ekipa.api.xp;

import app.ekipa.api.block.BlockService;
import app.ekipa.api.error.ApiException;
import app.ekipa.api.error.FieldErrorCode;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** XP leaderboards by scope (global, country, city, friends), sport and time window. */
@Service
public class XpLeaderboardService {
    static final int LIMIT = 50;
    private static final int SCAN = 1000;

    public record Entry(int rank, UUID userId, String username, String displayName, long xp, boolean you) {
    }

    public record Board(String scope, String window, String activity, List<Entry> entries, Entry me, boolean podium) {
    }

    public record Mine(long total, List<Map<String, Object>> recent) {
    }

    private final JdbcTemplate jdbc;
    private final Clock clock;

    public XpLeaderboardService(JdbcTemplate jdbc, Clock clock) {
        this.jdbc = jdbc;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public Board leaderboard(UUID viewer, String scope, String window, String activity) {
        String s = scope == null ? "global" : scope.toLowerCase();
        String w = window == null ? "all" : window.toLowerCase();
        if (!List.of("global", "country", "city", "friends").contains(s)) {
            throw ApiException.invalidField("scope", FieldErrorCode.INVALID);
        }
        Instant from = switch (w) {
            case "week" -> clock.instant().minus(Duration.ofDays(7));
            case "month" -> clock.instant().minus(Duration.ofDays(30));
            case "all" -> Instant.EPOCH;
            default -> throw ApiException.invalidField("window", FieldErrorCode.INVALID);
        };
        Map<String, Object> mine = jdbc.queryForMap("SELECT country_code, city_id FROM player_profiles WHERE user_id = ?", viewer);
        String friendExists = """
                EXISTS (SELECT 1 FROM friendships f WHERE (f.low_user_id = ? AND f.high_user_id = p.user_id)
                                                        OR (f.high_user_id = ? AND f.low_user_id = p.user_id))""";
        List<Object> args = new ArrayList<>();
        StringBuilder sql = new StringBuilder("""
                SELECT p.user_id, p.username, p.display_name, SUM(e.points) AS xp
                FROM player_xp_events e
                JOIN player_profiles p ON p.user_id = e.user_id
                JOIN users u ON u.id = e.user_id
                WHERE e.reversed_at IS NULL AND e.occurred_at >= ? AND u.deleted_at IS NULL
                  AND (p.user_id = ? OR NOT_BLOCKED(?, p.user_id))
                """);
        args.add(Timestamp.from(from));
        args.add(viewer);
        args.add(viewer); // NOT_BLOCKED binds the viewer twice
        args.add(viewer);
        if (activity != null && !activity.isBlank()) {
            sql.append(" AND e.activity_slug = ?\n");
            args.add(activity.trim().toLowerCase());
        }
        // Privacy: public profiles, the viewer, and friends of the viewer.
        sql.append(" AND (p.visibility = 'PUBLIC' OR p.user_id = ? OR ").append(friendExists).append(")\n");
        args.add(viewer);
        args.add(viewer);
        args.add(viewer);
        switch (s) {
            case "country" -> {
                sql.append(" AND p.country_code = ?\n");
                args.add(mine.get("country_code"));
            }
            case "city" -> {
                sql.append(" AND p.city_id = ?\n");
                args.add(mine.get("city_id"));
            }
            case "friends" -> {
                sql.append(" AND (p.user_id = ? OR ").append(friendExists).append(")\n");
                args.add(viewer);
                args.add(viewer);
                args.add(viewer);
            }
            default -> { }
        }
        sql.append(" GROUP BY p.user_id, p.username, p.display_name HAVING SUM(e.points) > 0 ORDER BY xp DESC, p.username, p.user_id LIMIT ?");
        args.add(SCAN);
        int[] position = {0};
        List<Entry> all = jdbc.query(BlockService.sql(sql.toString()), (rs, i) -> new Entry(++position[0],
                rs.getObject("user_id", UUID.class), rs.getString("username"), rs.getString("display_name"),
                rs.getLong("xp"), rs.getObject("user_id", UUID.class).equals(viewer)), args.toArray());
        List<Entry> top = all.stream().limit(LIMIT).toList();
        Entry me = all.stream().filter(Entry::you).findFirst().orElse(null);
        return new Board(s, w, activity, top, me, top.size() >= 3);
    }

    @Transactional(readOnly = true)
    public Mine mine(UUID userId) {
        Long total = jdbc.queryForObject(
                "SELECT COALESCE(SUM(points), 0) FROM player_xp_events WHERE user_id = ? AND reversed_at IS NULL", Long.class, userId);
        List<Map<String, Object>> recent = jdbc.queryForList("""
                SELECT id, kind, points, activity_slug AS "activitySlug", occurred_at AS "occurredAt", reversed_at AS "reversedAt"
                FROM player_xp_events WHERE user_id = ? ORDER BY occurred_at DESC LIMIT 30
                """, userId);
        return new Mine(total == null ? 0 : total, recent);
    }
}
