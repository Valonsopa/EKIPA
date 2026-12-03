package app.ekipa.api.admin;

import static app.ekipa.api.admin.AdminAuditLog.conflict;
import static app.ekipa.api.admin.AdminAuditLog.instant;
import static app.ekipa.api.admin.AdminAuditLog.notFound;

import app.ekipa.api.admin.AdminModels.AdminActionType;
import app.ekipa.api.admin.AdminModels.MatchDetail;
import app.ekipa.api.admin.AdminModels.MatchParticipant;
import app.ekipa.api.admin.AdminModels.MatchStatusFilter;
import app.ekipa.api.admin.AdminModels.MatchSummary;
import app.ekipa.api.admin.AdminModels.SubjectType;
import app.ekipa.api.security.AdminAuthorizationService;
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
 * Casual matches in the admin panel: list, filter, view and cancel (T07). Cancelling does what the organiser's own
 * cancel does (status CANCELLED, waitlist cleared) and is audited. Ended matches cannot be cancelled (PROPOSED),
 * because their informational results belong to them.
 */
@Service
public class AdminMatchService {
    private final JdbcTemplate jdbcTemplate;
    private final Clock clock;
    private final AdminAuthorizationService authorization;
    private final AdminAuditLog audit;

    public AdminMatchService(
            JdbcTemplate jdbcTemplate,
            Clock clock,
            AdminAuthorizationService authorization,
            AdminAuditLog audit) {
        this.jdbcTemplate = jdbcTemplate;
        this.clock = clock;
        this.authorization = authorization;
        this.audit = audit;
    }

    /** Latest start first. {@code query} matches the title or the organiser's username. */
    @Transactional(readOnly = true)
    public List<MatchSummary> list(
            UUID actorId, String query, MatchStatusFilter status, String activitySlug, Integer limit, Integer offset) {
        authorization.requireModerator(actorId);
        StringBuilder where = new StringBuilder(" WHERE 1 = 1");
        List<Object> arguments = new ArrayList<>();
        String pattern = AdminAuditLog.contains(query);
        if (pattern != null) {
            where.append(" AND (LOWER(m.title) LIKE ? ESCAPE '\\' OR LOWER(p.username) LIKE ? ESCAPE '\\')");
            arguments.add(pattern);
            arguments.add(pattern);
        }
        if (status != null) {
            where.append(" AND m.status = ?");
            arguments.add(status.name());
        }
        if (activitySlug != null && !activitySlug.isBlank()) {
            where.append(" AND m.activity_slug = ?");
            arguments.add(activitySlug.trim());
        }
        arguments.add(AdminAuditLog.limit(limit));
        arguments.add(AdminAuditLog.offset(offset));
        return jdbcTemplate.query(MATCH_SELECT + where + " ORDER BY m.start_at DESC, m.id LIMIT ? OFFSET ?",
                AdminMatchService::mapMatch, arguments.toArray());
    }

    @Transactional(readOnly = true)
    public MatchDetail get(UUID actorId, UUID matchId) {
        authorization.requireModerator(actorId);
        return detail(matchId);
    }

    @Transactional
    public MatchDetail cancel(UUID actorId, UUID matchId, String rawReason) {
        authorization.requireModerator(actorId);
        String reason = AdminAuditLog.reason(rawReason);
        record Locked(UUID ownerId, String status, Instant endAt) {}
        List<Locked> locked = jdbcTemplate.query(
                "SELECT owner_id, status, end_at FROM matches WHERE id = ? FOR UPDATE",
                (rs, row) -> new Locked(rs.getObject("owner_id", UUID.class), rs.getString("status"),
                        instant(rs, "end_at")), matchId);
        if (locked.isEmpty()) {
            throw notFound("Match");
        }
        Instant now = clock.instant();
        if ("CANCELLED".equals(locked.get(0).status())) {
            throw conflict("The match is already cancelled");
        }
        if (!locked.get(0).endAt().isAfter(now)) {
            throw conflict("The match has already ended");
        }
        jdbcTemplate.update("UPDATE matches SET status = 'CANCELLED', updated_at = ? WHERE id = ?",
                Timestamp.from(now), matchId);
        jdbcTemplate.update("DELETE FROM match_waitlist WHERE match_id = ?", matchId);
        audit.record(actorId, AdminActionType.MATCH_CANCELLED, SubjectType.MATCH, matchId, locked.get(0).ownerId(),
                reason, now);
        return detail(matchId);
    }

    private MatchDetail detail(UUID matchId) {
        record Found(MatchSummary summary, String description) {}
        Found found = jdbcTemplate.query(MATCH_SELECT + " WHERE m.id = ?",
                        (rs, row) -> new Found(mapMatch(rs, row), rs.getString("description")), matchId)
                .stream().findFirst().orElseThrow(() -> notFound("Match"));
        List<MatchParticipant> participants = jdbcTemplate.query("""
                SELECT mp.user_id, p.username, mp.joined_at
                FROM match_participants mp LEFT JOIN player_profiles p ON p.user_id = mp.user_id
                WHERE mp.match_id = ? ORDER BY mp.joined_at, mp.user_id
                """, (rs, row) -> new MatchParticipant(
                rs.getObject("user_id", UUID.class), rs.getString("username"), instant(rs, "joined_at")), matchId);
        Integer waitlist = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM match_waitlist WHERE match_id = ?", Integer.class, matchId);
        return new MatchDetail(found.summary(), found.description(), participants, waitlist == null ? 0 : waitlist,
                audit.forSubject(SubjectType.MATCH, matchId));
    }

    private static final String MATCH_SELECT = """
            SELECT m.id, m.title, m.description, m.activity_slug, m.owner_id, p.username AS owner_username,
                   m.start_at, m.end_at, m.max_players, m.status, m.created_at,
                   (SELECT COUNT(*) FROM match_participants mp WHERE mp.match_id = m.id) AS participant_count,
                   (SELECT COUNT(*) FROM moderation_reports r WHERE r.target_type = 'MATCH' AND r.target_id = m.id
                        AND r.status IN ('OPEN', 'UNDER_REVIEW')) AS open_reports
            FROM matches m
            LEFT JOIN player_profiles p ON p.user_id = m.owner_id
            """;

    private static MatchSummary mapMatch(ResultSet rs, int row) throws SQLException {
        return new MatchSummary(
                rs.getObject("id", UUID.class),
                rs.getString("title"),
                rs.getString("activity_slug"),
                rs.getObject("owner_id", UUID.class),
                rs.getString("owner_username"),
                instant(rs, "start_at"),
                instant(rs, "end_at"),
                rs.getInt("max_players"),
                rs.getInt("participant_count"),
                MatchStatusFilter.valueOf(rs.getString("status")),
                rs.getInt("open_reports"),
                instant(rs, "created_at"));
    }
}
