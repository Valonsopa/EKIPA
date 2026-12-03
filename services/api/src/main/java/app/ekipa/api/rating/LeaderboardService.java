package app.ekipa.api.rating;

import app.ekipa.api.block.BlockService;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** The highest ratings of an activity's active season. Teams and players the viewer is blocked with are left out. */
@Service
public class LeaderboardService {
    /** PROPOSED: how many entries a leaderboard shows. */
    static final int LIMIT = 50;

    private final JdbcTemplate jdbcTemplate;

    public LeaderboardService(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    @Transactional(readOnly = true)
    public LeaderboardResponse leaderboard(UUID viewerId, String activitySlug, SubjectType type) {
        record Season(UUID id, String name) {}
        List<Season> active = jdbcTemplate.query(
                "SELECT id, name FROM seasons WHERE active_activity_slug = ?",
                (rs, row) -> new Season(rs.getObject("id", UUID.class), rs.getString("name")), activitySlug);
        if (active.isEmpty()) {
            return new LeaderboardResponse(activitySlug, null, null, type, List.of());
        }
        Season season = active.get(0);
        String query = type == SubjectType.TEAM
                ? """
                SELECT r.subject_id, t.name AS name, r.rating, r.games_played, r.wins, r.draws, r.losses
                FROM competitor_ratings r
                JOIN official_teams t ON t.id = r.subject_id
                WHERE r.season_id = ? AND r.subject_type = 'TEAM' AND t.status IN ('PENDING', 'ACTIVE')
                  AND NOT_BLOCKED(?, t.owner_user_id)
                ORDER BY r.rating DESC, t.name, r.subject_id
                LIMIT ?
                """
                : """
                SELECT r.subject_id, p.username AS name, r.rating, r.games_played, r.wins, r.draws, r.losses
                FROM competitor_ratings r
                JOIN player_profiles p ON p.user_id = r.subject_id
                WHERE r.season_id = ? AND r.subject_type = 'PLAYER'
                  AND NOT_BLOCKED(?, p.user_id)
                ORDER BY r.rating DESC, p.username, r.subject_id
                LIMIT ?
                """;
        int[] position = {0};
        List<LeaderboardEntry> entries = jdbcTemplate.query(BlockService.sql(query), (rs, row) -> new LeaderboardEntry(
                ++position[0],
                rs.getObject("subject_id", UUID.class),
                rs.getString("name"),
                rs.getInt("rating"),
                rs.getInt("games_played"),
                rs.getInt("wins"),
                rs.getInt("draws"),
                rs.getInt("losses")), season.id(), viewerId, viewerId, LIMIT);
        return new LeaderboardResponse(activitySlug, season.id(), season.name(), type, entries);
    }
}
