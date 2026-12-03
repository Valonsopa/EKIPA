package app.ekipa.api.tournament;

import app.ekipa.api.block.BlockService;
import app.ekipa.api.error.ApiException;
import app.ekipa.api.error.ErrorCode;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

/**
 * Shared reads for the tournament services. Every change to a tournament (registration, start, referee, result,
 * dispute) first locks the tournament row, so changes to one tournament run one after another.
 */
@Component
class TournamentQueries {
    private final JdbcTemplate jdbcTemplate;
    private final BlockService blockService;

    TournamentQueries(JdbcTemplate jdbcTemplate, BlockService blockService) {
        this.jdbcTemplate = jdbcTemplate;
        this.blockService = blockService;
    }

    record TournamentRow(
            UUID id,
            String activitySlug,
            UUID organiserId,
            String name,
            TournamentFormat format,
            int groupCount,
            int advancePerGroup,
            TournamentStatus status) {}

    record FixtureRow(
            UUID id,
            UUID tournamentId,
            FixtureStage stage,
            String groupLabel,
            int round,
            int slot,
            UUID homeTeamId,
            UUID awayTeamId,
            UUID refereeId,
            FixtureStatus status,
            Integer homeScore,
            Integer awayScore,
            UUID winnerTeamId) {}

    record ResultRow(UUID id, UUID fixtureId, UUID submittedBy, int homeScore, int awayScore, ResultStatus status) {}

    record DisputeRow(UUID id, UUID resultId, UUID openedBy, DisputeStatus status) {}

    /**
     * Any signed-in user can see a tournament (it is a public competition), unless they and the organiser have
     * blocked each other. With {@code lock} the tournament row stays locked until the transaction ends.
     */
    TournamentRow visible(UUID viewerId, UUID tournamentId, boolean lock) {
        if (lock) {
            List<UUID> locked = jdbcTemplate.queryForList(
                    "SELECT id FROM tournaments WHERE id = ? FOR UPDATE", UUID.class, tournamentId);
            if (locked.isEmpty()) {
                throw notFound();
            }
        }
        TournamentRow tournament = jdbcTemplate.query("SELECT * FROM tournaments WHERE id = ?",
                TournamentQueries::mapTournament, tournamentId).stream().findFirst()
                .orElseThrow(TournamentQueries::notFound);
        if (blockService.isBlocked(viewerId, tournament.organiserId())) {
            throw notFound();
        }
        // Every tournament write takes this lock first, so nothing changes a tournament once staff cancelled it.
        if (lock && tournament.status() == TournamentStatus.CANCELLED) {
            throw new ApiException(HttpStatus.CONFLICT, ErrorCode.TOURNAMENT_CANCELLED);
        }
        return tournament;
    }

    FixtureRow fixture(UUID tournamentId, UUID fixtureId) {
        return jdbcTemplate.query("SELECT * FROM tournament_fixtures WHERE id = ? AND tournament_id = ?",
                TournamentQueries::mapFixture, fixtureId, tournamentId).stream().findFirst()
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Fixture not found"));
    }

    List<FixtureRow> fixtures(UUID tournamentId) {
        return jdbcTemplate.query("""
                SELECT * FROM tournament_fixtures WHERE tournament_id = ?
                ORDER BY CASE WHEN stage = 'GROUP' THEN 0 ELSE 1 END, group_label, round_number, slot
                """, TournamentQueries::mapFixture, tournamentId);
    }

    Optional<ResultRow> result(UUID fixtureId) {
        return jdbcTemplate.query("SELECT * FROM fixture_results WHERE fixture_id = ?",
                (rs, row) -> new ResultRow(
                        rs.getObject("id", UUID.class),
                        rs.getObject("fixture_id", UUID.class),
                        rs.getObject("submitted_by_user_id", UUID.class),
                        rs.getInt("home_score"),
                        rs.getInt("away_score"),
                        ResultStatus.valueOf(rs.getString("status"))), fixtureId).stream().findFirst();
    }

    Optional<DisputeRow> dispute(UUID resultId) {
        return jdbcTemplate.query("SELECT * FROM result_disputes WHERE result_id = ?",
                (rs, row) -> new DisputeRow(
                        rs.getObject("id", UUID.class),
                        rs.getObject("result_id", UUID.class),
                        rs.getObject("opened_by_user_id", UUID.class),
                        DisputeStatus.valueOf(rs.getString("status"))), resultId).stream().findFirst();
    }

    /** Owner or captain of the team. */
    boolean isManager(UUID teamId, UUID userId) {
        if (teamId == null) {
            return false;
        }
        return count("""
                SELECT COUNT(*) FROM official_team_memberships
                WHERE team_id = ? AND user_id = ? AND role IN ('OWNER', 'CAPTAIN')
                """, teamId, userId) > 0;
    }

    boolean isMember(UUID teamId, UUID userId) {
        return teamId != null && count(
                "SELECT COUNT(*) FROM official_team_memberships WHERE team_id = ? AND user_id = ?",
                teamId, userId) > 0;
    }

    boolean isSuperAdmin(UUID userId) {
        return count("SELECT COUNT(*) FROM user_roles WHERE user_id = ? AND role_code = 'SUPER_ADMIN'", userId) > 0;
    }

    private int count(String sql, Object... arguments) {
        Integer count = jdbcTemplate.queryForObject(sql, Integer.class, arguments);
        return count == null ? 0 : count;
    }

    static ResponseStatusException notFound() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, "Tournament not found");
    }

    private static TournamentRow mapTournament(ResultSet rs, int row) throws SQLException {
        return new TournamentRow(
                rs.getObject("id", UUID.class),
                rs.getString("activity_slug"),
                rs.getObject("organiser_user_id", UUID.class),
                rs.getString("name"),
                TournamentFormat.valueOf(rs.getString("bracket_format")),
                rs.getInt("group_count"),
                rs.getInt("advance_per_group"),
                TournamentStatus.of(rs));
    }

    static FixtureRow mapFixture(ResultSet rs, int row) throws SQLException {
        return new FixtureRow(
                rs.getObject("id", UUID.class),
                rs.getObject("tournament_id", UUID.class),
                FixtureStage.valueOf(rs.getString("stage")),
                rs.getString("group_label"),
                rs.getInt("round_number"),
                rs.getInt("slot"),
                rs.getObject("home_team_id", UUID.class),
                rs.getObject("away_team_id", UUID.class),
                rs.getObject("referee_user_id", UUID.class),
                FixtureStatus.valueOf(rs.getString("status")),
                rs.getObject("home_score", Integer.class),
                rs.getObject("away_score", Integer.class),
                rs.getObject("winner_team_id", UUID.class));
    }
}
