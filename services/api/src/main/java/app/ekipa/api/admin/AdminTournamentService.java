package app.ekipa.api.admin;

import static app.ekipa.api.admin.AdminAuditLog.conflict;
import static app.ekipa.api.admin.AdminAuditLog.instant;
import static app.ekipa.api.admin.AdminAuditLog.notFound;

import app.ekipa.api.admin.AdminModels.AdminActionType;
import app.ekipa.api.admin.AdminModels.SubjectType;
import app.ekipa.api.admin.AdminModels.TournamentDetail;
import app.ekipa.api.admin.AdminModels.TournamentSummary;
import app.ekipa.api.admin.AdminModels.TournamentTeam;
import app.ekipa.api.security.AdminAuthorizationService;
import app.ekipa.api.tournament.TournamentStatus;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Tournaments in the admin panel: list, filter, view and cancel (T07). A cancelled tournament keeps its teams,
 * fixtures and verified results (ratings already applied stay), but nothing about it can change any more: every
 * tournament write locks the row and answers 409 {@code TOURNAMENT_CANCELLED}. A completed tournament cannot be
 * cancelled (PROPOSED).
 */
@Service
public class AdminTournamentService {
    private final JdbcTemplate jdbcTemplate;
    private final Clock clock;
    private final AdminAuthorizationService authorization;
    private final AdminAuditLog audit;

    public AdminTournamentService(
            JdbcTemplate jdbcTemplate,
            Clock clock,
            AdminAuthorizationService authorization,
            AdminAuditLog audit) {
        this.jdbcTemplate = jdbcTemplate;
        this.clock = clock;
        this.authorization = authorization;
        this.audit = audit;
    }

    /** Newest first. {@code query} matches the name or the organiser's username. */
    @Transactional(readOnly = true)
    public List<TournamentSummary> list(
            UUID actorId, String query, TournamentStatus status, String activitySlug, Integer limit, Integer offset) {
        authorization.requireModerator(actorId);
        StringBuilder where = new StringBuilder(" WHERE 1 = 1");
        List<Object> arguments = new ArrayList<>();
        String pattern = AdminAuditLog.contains(query);
        if (pattern != null) {
            where.append(" AND (LOWER(t.name) LIKE ? ESCAPE '\\' OR LOWER(p.username) LIKE ? ESCAPE '\\')");
            arguments.add(pattern);
            arguments.add(pattern);
        }
        if (status == TournamentStatus.CANCELLED) {
            where.append(" AND t.cancelled_at IS NOT NULL");
        } else if (status != null) {
            where.append(" AND t.cancelled_at IS NULL AND t.status = ?");
            arguments.add(status.name());
        }
        if (activitySlug != null && !activitySlug.isBlank()) {
            where.append(" AND t.activity_slug = ?");
            arguments.add(activitySlug.trim());
        }
        arguments.add(AdminAuditLog.limit(limit));
        arguments.add(AdminAuditLog.offset(offset));
        return jdbcTemplate.query(TOURNAMENT_SELECT + where + " ORDER BY t.created_at DESC, t.id LIMIT ? OFFSET ?",
                AdminTournamentService::mapTournament, arguments.toArray());
    }

    @Transactional(readOnly = true)
    public TournamentDetail get(UUID actorId, UUID tournamentId) {
        authorization.requireModerator(actorId);
        return detail(tournamentId);
    }

    @Transactional
    public TournamentDetail cancel(UUID actorId, UUID tournamentId, String rawReason) {
        authorization.requireModerator(actorId);
        String reason = AdminAuditLog.reason(rawReason);
        record Locked(UUID organiserId, String status, Timestamp cancelledAt) {}
        // The same row lock every tournament write takes first, so no result or registration slips in after this.
        List<Locked> locked = jdbcTemplate.query(
                "SELECT organiser_user_id, status, cancelled_at FROM tournaments WHERE id = ? FOR UPDATE",
                (rs, row) -> new Locked(rs.getObject("organiser_user_id", UUID.class), rs.getString("status"),
                        rs.getTimestamp("cancelled_at")), tournamentId);
        if (locked.isEmpty()) {
            throw notFound("Tournament");
        }
        if (locked.get(0).cancelledAt() != null) {
            throw conflict("The tournament is already cancelled");
        }
        if (TournamentStatus.COMPLETED.name().equals(locked.get(0).status())) {
            throw conflict("A completed tournament cannot be cancelled");
        }
        Instant now = clock.instant();
        jdbcTemplate.update("""
                UPDATE tournaments SET cancelled_at = ?, cancelled_by = ?, cancel_reason = ?, updated_at = ?
                WHERE id = ?
                """, Timestamp.from(now), actorId, reason, Timestamp.from(now), tournamentId);
        audit.record(actorId, AdminActionType.TOURNAMENT_CANCELLED, SubjectType.TOURNAMENT, tournamentId,
                locked.get(0).organiserId(), reason, now);
        return detail(tournamentId);
    }

    private TournamentDetail detail(UUID tournamentId) {
        record Found(TournamentSummary summary, String cancelReason) {}
        Found found = jdbcTemplate.query(TOURNAMENT_SELECT + " WHERE t.id = ?",
                        (rs, row) -> new Found(mapTournament(rs, row), rs.getString("cancel_reason")), tournamentId)
                .stream().findFirst().orElseThrow(() -> notFound("Tournament"));
        List<TournamentTeam> teams = jdbcTemplate.query("""
                SELECT tt.team_id, ot.name FROM tournament_teams tt
                JOIN official_teams ot ON ot.id = tt.team_id
                WHERE tt.tournament_id = ? ORDER BY tt.registration_seq
                """, (rs, row) -> new TournamentTeam(rs.getObject("team_id", UUID.class), rs.getString("name")),
                tournamentId);
        record Counts(int fixtures, int completed, int disputes) {}
        Counts counts = jdbcTemplate.queryForObject("""
                SELECT (SELECT COUNT(*) FROM tournament_fixtures f WHERE f.tournament_id = ?) AS fixtures,
                       (SELECT COUNT(*) FROM tournament_fixtures f WHERE f.tournament_id = ?
                            AND f.status = 'COMPLETED') AS completed,
                       (SELECT COUNT(*) FROM result_disputes d
                            JOIN fixture_results r ON r.id = d.result_id
                            JOIN tournament_fixtures f ON f.id = r.fixture_id
                            WHERE f.tournament_id = ? AND d.status IN ('OPEN', 'UNDER_REVIEW')) AS disputes
                """, (rs, row) -> new Counts(rs.getInt("fixtures"), rs.getInt("completed"), rs.getInt("disputes")),
                tournamentId, tournamentId, tournamentId);
        return new TournamentDetail(found.summary(), found.cancelReason(), teams, counts.fixtures(),
                counts.completed(), counts.disputes(), audit.forSubject(SubjectType.TOURNAMENT, tournamentId));
    }

    private static final String TOURNAMENT_SELECT = """
            SELECT t.id, t.name, t.activity_slug, t.organiser_user_id, p.username AS organiser_username,
                   t.bracket_format, t.status, t.created_at, t.cancelled_at, t.cancel_reason,
                   (SELECT COUNT(*) FROM tournament_teams tt WHERE tt.tournament_id = t.id) AS team_count
            FROM tournaments t
            LEFT JOIN player_profiles p ON p.user_id = t.organiser_user_id
            """;

    private static TournamentSummary mapTournament(ResultSet rs, int row) throws SQLException {
        return new TournamentSummary(
                rs.getObject("id", UUID.class),
                rs.getString("name"),
                rs.getString("activity_slug"),
                rs.getObject("organiser_user_id", UUID.class),
                rs.getString("organiser_username"),
                rs.getString("bracket_format"),
                TournamentStatus.of(rs),
                rs.getInt("team_count"),
                instant(rs, "created_at"),
                instant(rs, "cancelled_at"));
    }
}
