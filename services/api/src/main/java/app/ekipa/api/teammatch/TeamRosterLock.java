package app.ekipa.api.teammatch;

import app.ekipa.api.error.ApiException;
import app.ekipa.api.error.ErrorCode;
import java.sql.Timestamp;
import java.time.Clock;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Roster lock for team matches. When the away team accepts a challenge, the members of both teams are
 * copied to the match roster. Until that match ends (or is cancelled) those players cannot leave or be
 * removed from their team. Every roster change locks the team row first, the same row the accept locks,
 * so a change and an accept never interleave.
 */
@Component
public class TeamRosterLock {
    private final JdbcTemplate jdbcTemplate;
    private final Clock clock;

    public TeamRosterLock(JdbcTemplate jdbcTemplate, Clock clock) {
        this.jdbcTemplate = jdbcTemplate;
        this.clock = clock;
    }

    /** Locks the team row for the rest of the caller's transaction. */
    @Transactional(propagation = Propagation.MANDATORY)
    public void lockTeam(UUID teamId) {
        jdbcTemplate.queryForList("SELECT id FROM official_teams WHERE id = ? FOR UPDATE", UUID.class, teamId);
    }

    /** Throws 409 TEAM_ROSTER_LOCKED when the player is on a locked roster of this team that is still live. */
    @Transactional(propagation = Propagation.MANDATORY)
    public void ensureNotLocked(UUID teamId, UUID userId) {
        Integer locked = jdbcTemplate.queryForObject("""
                SELECT COUNT(*)
                FROM team_match_roster r
                JOIN team_matches m ON m.id = r.team_match_id
                WHERE r.team_id = ? AND r.user_id = ? AND m.status = 'CONFIRMED' AND m.end_at > ?
                """, Integer.class, teamId, userId, Timestamp.from(clock.instant()));
        if (locked != null && locked > 0) {
            throw new ApiException(HttpStatus.CONFLICT, ErrorCode.TEAM_ROSTER_LOCKED);
        }
    }
}
