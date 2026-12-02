package app.ekipa.api.teammatch;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/** Shared reads for the team-match services: the match row, team roles and the locked roster. */
@Component
class TeamMatchQueries {
    private final JdbcTemplate jdbcTemplate;

    TeamMatchQueries(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    /** Loads the match; with {@code lock} the match row stays locked until the transaction ends. */
    Optional<TeamMatchState> find(UUID matchId, boolean lock) {
        if (lock) {
            List<UUID> locked = jdbcTemplate.queryForList(
                    "SELECT id FROM team_matches WHERE id = ? FOR UPDATE", UUID.class, matchId);
            if (locked.isEmpty()) {
                return Optional.empty();
            }
        }
        return jdbcTemplate.query("""
                SELECT m.id, m.activity_slug, m.home_team_id, m.away_team_id,
                       home.owner_user_id AS home_owner_id, away.owner_user_id AS away_owner_id,
                       m.challenged_by_user_id, m.referee_user_id, m.start_at, m.end_at, m.status
                FROM team_matches m
                JOIN official_teams home ON home.id = m.home_team_id
                JOIN official_teams away ON away.id = m.away_team_id
                WHERE m.id = ?
                """, (rs, row) -> new TeamMatchState(
                rs.getObject("id", UUID.class),
                rs.getString("activity_slug"),
                rs.getObject("home_team_id", UUID.class),
                rs.getObject("away_team_id", UUID.class),
                rs.getObject("home_owner_id", UUID.class),
                rs.getObject("away_owner_id", UUID.class),
                rs.getObject("challenged_by_user_id", UUID.class),
                rs.getObject("referee_user_id", UUID.class),
                rs.getTimestamp("start_at").toInstant(),
                rs.getTimestamp("end_at").toInstant(),
                TeamMatchStatus.valueOf(rs.getString("status"))), matchId).stream().findFirst();
    }

    /** True when the user is the owner or a captain of the team. */
    boolean isManager(UUID teamId, UUID userId) {
        return count("""
                SELECT COUNT(*) FROM official_team_memberships
                WHERE team_id = ? AND user_id = ? AND role IN ('OWNER', 'CAPTAIN')
                """, teamId, userId) > 0;
    }

    boolean isMember(UUID teamId, UUID userId) {
        return count("SELECT COUNT(*) FROM official_team_memberships WHERE team_id = ? AND user_id = ?",
                teamId, userId) > 0;
    }

    boolean onRoster(UUID matchId, UUID userId) {
        return count("SELECT COUNT(*) FROM team_match_roster WHERE team_match_id = ? AND user_id = ?",
                matchId, userId) > 0;
    }

    /** Manager of either team, assigned referee, rostered player or current member of either team. */
    boolean canView(TeamMatchState match, UUID userId) {
        return userId.equals(match.refereeUserId())
                || isMember(match.homeTeamId(), userId)
                || isMember(match.awayTeamId(), userId)
                || onRoster(match.id(), userId);
    }

    /** Locks the two team rows in a fixed order, so concurrent roster changes queue behind each other. */
    void lockTeams(UUID firstTeamId, UUID secondTeamId) {
        UUID low = firstTeamId.compareTo(secondTeamId) < 0 ? firstTeamId : secondTeamId;
        UUID high = firstTeamId.compareTo(secondTeamId) < 0 ? secondTeamId : firstTeamId;
        jdbcTemplate.queryForList("SELECT id FROM official_teams WHERE id = ? FOR UPDATE", UUID.class, low);
        jdbcTemplate.queryForList("SELECT id FROM official_teams WHERE id = ? FOR UPDATE", UUID.class, high);
    }

    private int count(String sql, Object... arguments) {
        Integer count = jdbcTemplate.queryForObject(sql, Integer.class, arguments);
        return count == null ? 0 : count;
    }
}
