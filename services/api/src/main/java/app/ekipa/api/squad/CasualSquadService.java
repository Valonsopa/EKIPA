package app.ekipa.api.squad;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class CasualSquadService {
    private static final String SELECT_COLUMNS = """
            s.id, s.owner_user_id, p.username AS owner_username, s.activity_slug,
            t.name AS activity_name, s.format_code, s.name, s.description, s.max_members,
            (SELECT COUNT(*) FROM casual_squad_members m
             WHERE m.squad_id = s.id AND m.status = 'ACTIVE') AS member_count,
            s.status,
            CASE WHEN s.owner_user_id = ? THEN 'OWNER'
                 WHEN EXISTS (SELECT 1 FROM casual_squad_members vm
                              WHERE vm.squad_id = s.id AND vm.user_id = ? AND vm.status = 'ACTIVE')
                 THEN 'MEMBER' ELSE 'NONE' END AS viewer_status,
            s.created_at
            """;

    private final JdbcTemplate jdbcTemplate;
    private final Clock clock;

    public CasualSquadService(JdbcTemplate jdbcTemplate, Clock clock) {
        this.jdbcTemplate = jdbcTemplate;
        this.clock = clock;
    }

    @Transactional
    public CasualSquadResponse create(UUID ownerId, CasualSquadCreateRequest request) {
        String activity = request.activitySlug().trim().toLowerCase(Locale.ROOT);
        String format = request.formatCode().trim().toLowerCase(Locale.ROOT);
        List<String> activities = jdbcTemplate.queryForList("""
                SELECT a.slug FROM activities a
                JOIN activity_formats f ON f.activity_slug = a.slug
                WHERE a.slug = ? AND f.code = ? AND a.active = TRUE
                """, String.class, activity, format);
        if (activities.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, "Activity format is unavailable");
        }
        if (!hasSelectedActivity(ownerId, activity)) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, "Activity is not selected on profile");
        }

        UUID squadId = UUID.randomUUID();
        Timestamp now = timestamp(clock.instant());
        String name = request.name().trim();
        if (name.length() < 3) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Squad name must contain at least 3 characters");
        }
        String description = request.description() == null || request.description().isBlank()
                ? null : request.description().trim();
        jdbcTemplate.update("""
                INSERT INTO casual_squads
                    (id, owner_user_id, activity_slug, format_code, name, description,
                     max_members, status, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, 'OPEN', ?, ?)
                """,
                squadId, ownerId, activity, format, name, description,
                request.maxMembers(), now, now);
        jdbcTemplate.update("""
                INSERT INTO casual_squad_members
                    (squad_id, user_id, role, status, joined_at, updated_at)
                VALUES (?, ?, 'OWNER', 'ACTIVE', ?, ?)
                """, squadId, ownerId, now, now);
        return findVisible(squadId, ownerId, "sq");
    }

    @Transactional(readOnly = true)
    public List<CasualSquadResponse> list(UUID viewerId, String activitySlug, String query, String locale) {
        String normalizedActivity = activitySlug == null || activitySlug.isBlank()
                ? null : activitySlug.trim().toLowerCase(Locale.ROOT);
        String normalizedQuery = query == null || query.isBlank()
                ? null : query.trim().toLowerCase(Locale.ROOT);
        String normalizedLocale = locale == null ? "sq" : locale.toLowerCase(Locale.ROOT);
        if (!List.of("sq", "mk", "en").contains(normalizedLocale)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unsupported locale");
        }
        if (normalizedQuery != null && (normalizedQuery.length() < 2 || normalizedQuery.length() > 50)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Search query must be 2 to 50 characters");
        }
        return jdbcTemplate.query("""
                SELECT %s
                FROM casual_squads s
                JOIN player_profiles p ON p.user_id = s.owner_user_id
                JOIN activity_translations t
                  ON t.activity_slug = s.activity_slug AND t.locale = ?
                WHERE s.status IN ('OPEN', 'FULL')
                    AND (s.owner_user_id = ? OR p.visibility = 'PUBLIC' OR (
                        p.visibility = 'FRIENDS' AND EXISTS (
                            SELECT 1 FROM friendships f
                            WHERE (f.low_user_id = ? AND f.high_user_id = s.owner_user_id)
                                OR (f.high_user_id = ? AND f.low_user_id = s.owner_user_id)
                        )
                    ))
                    AND NOT EXISTS (
                        SELECT 1 FROM user_blocks b
                        WHERE (b.blocker_user_id = ? AND b.blocked_user_id = s.owner_user_id)
                            OR (b.blocker_user_id = s.owner_user_id AND b.blocked_user_id = ?)
                    )
                    AND (CAST(? AS VARCHAR) IS NULL OR s.activity_slug = CAST(? AS VARCHAR))
                    AND (CAST(? AS VARCHAR) IS NULL OR
                        POSITION(CAST(? AS VARCHAR) IN LOWER(s.name)) > 0 OR
                        POSITION(CAST(? AS VARCHAR) IN LOWER(COALESCE(s.description, ''))) > 0 OR
                        POSITION(CAST(? AS VARCHAR) IN LOWER(p.username)) > 0)
                ORDER BY CASE WHEN s.status = 'OPEN' THEN 0 ELSE 1 END,
                         s.created_at DESC, LOWER(s.name)
                LIMIT 50
                """.formatted(SELECT_COLUMNS), this::map,
                viewerId, viewerId,
                normalizedLocale,
                viewerId, viewerId, viewerId,
                viewerId, viewerId,
                normalizedActivity, normalizedActivity,
                normalizedQuery, normalizedQuery, normalizedQuery, normalizedQuery);
    }

    @Transactional
    public CasualSquadResponse join(UUID userId, UUID squadId) {
        List<UUID> rows = jdbcTemplate.queryForList(
                "SELECT id FROM casual_squads WHERE id = ? FOR UPDATE", UUID.class, squadId);
        if (rows.isEmpty()) throw notFound();

        CasualSquadResponse squad = findVisible(squadId, userId, "sq");
        if (squad.status() == CasualSquadStatus.CANCELLED) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Casual squad is closed");
        }
        if (squad.viewerStatus() != CasualSquadViewerStatus.NONE) return squad;
        if (squad.status() != CasualSquadStatus.OPEN) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Casual squad is full or closed");
        }
        if (!hasSelectedActivity(userId, squad.activitySlug())) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, "Activity is not selected on profile");
        }
        Timestamp now = timestamp(clock.instant());
        List<String> membership = jdbcTemplate.queryForList("""
                SELECT status FROM casual_squad_members WHERE squad_id = ? AND user_id = ? FOR UPDATE
                """, String.class, squadId, userId);
        int memberCount = jdbcTemplate.queryForObject("""
                SELECT COUNT(*) FROM casual_squad_members WHERE squad_id = ? AND status = 'ACTIVE'
                """, Integer.class, squadId);
        if (memberCount >= squad.maxMembers()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Casual squad is full");
        }
        if (membership.isEmpty()) {
            jdbcTemplate.update("""
                    INSERT INTO casual_squad_members
                        (squad_id, user_id, role, status, joined_at, updated_at)
                    VALUES (?, ?, 'MEMBER', 'ACTIVE', ?, ?)
                    """, squadId, userId, now, now);
        } else {
            jdbcTemplate.update("""
                    UPDATE casual_squad_members
                    SET status = 'ACTIVE', joined_at = ?, updated_at = ?
                    WHERE squad_id = ? AND user_id = ?
                    """, now, now, squadId, userId);
        }
        updateStatus(squadId, squad.maxMembers(), now);
        return findVisible(squadId, userId, "sq");
    }

    @Transactional
    public void leave(UUID userId, UUID squadId) {
        List<SquadLeaveState> rows = jdbcTemplate.query("""
                SELECT owner_user_id, status, max_members
                FROM casual_squads WHERE id = ? FOR UPDATE
                """, (resultSet, rowNumber) -> new SquadLeaveState(
                resultSet.getObject("owner_user_id", UUID.class),
                CasualSquadStatus.valueOf(resultSet.getString("status")),
                resultSet.getInt("max_members")), squadId);
        if (rows.isEmpty()) throw notFound();
        SquadLeaveState squad = rows.get(0);
        if (squad.status() == CasualSquadStatus.CANCELLED) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Casual squad is closed");
        }
        if (squad.ownerId().equals(userId)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Owner must cancel the casual squad");
        }
        List<String> memberships = jdbcTemplate.queryForList("""
                SELECT status FROM casual_squad_members
                WHERE squad_id = ? AND user_id = ? FOR UPDATE
                """, String.class, squadId, userId);
        if (memberships.isEmpty() || !"ACTIVE".equals(memberships.get(0))) {
            throw notFound();
        }
        Timestamp now = timestamp(clock.instant());
        jdbcTemplate.update("""
                UPDATE casual_squad_members SET status = 'LEFT', updated_at = ?
                WHERE squad_id = ? AND user_id = ? AND status = 'ACTIVE'
                """, now, squadId, userId);
        updateStatus(squadId, squad.maxMembers(), now);
    }

    @Transactional
    public void cancel(UUID ownerId, UUID squadId) {
        int updated = jdbcTemplate.update("""
                UPDATE casual_squads SET status = 'CANCELLED', updated_at = ?
                WHERE id = ? AND owner_user_id = ? AND status IN ('OPEN', 'FULL')
                """, timestamp(clock.instant()), squadId, ownerId);
        if (updated == 0) throw notFound();
    }

    private void updateStatus(UUID squadId, int maxMembers, Timestamp now) {
        jdbcTemplate.update("""
                UPDATE casual_squads
                SET status = CASE WHEN
                    (SELECT COUNT(*) FROM casual_squad_members m
                     WHERE m.squad_id = ? AND m.status = 'ACTIVE') >= ?
                    THEN 'FULL' ELSE 'OPEN' END,
                    updated_at = ?
                WHERE id = ? AND status <> 'CANCELLED'
                """, squadId, maxMembers, now, squadId);
    }

    private CasualSquadResponse findVisible(UUID squadId, UUID viewerId, String locale) {
        List<CasualSquadResponse> rows = jdbcTemplate.query("""
                SELECT %s
                FROM casual_squads s
                JOIN player_profiles p ON p.user_id = s.owner_user_id
                JOIN activity_translations t
                  ON t.activity_slug = s.activity_slug AND t.locale = ?
                WHERE s.id = ? AND (
                    s.owner_user_id = ? OR p.visibility = 'PUBLIC' OR (
                        p.visibility = 'FRIENDS' AND EXISTS (
                            SELECT 1 FROM friendships f
                            WHERE (f.low_user_id = ? AND f.high_user_id = s.owner_user_id)
                                OR (f.high_user_id = ? AND f.low_user_id = s.owner_user_id)
                        )
                    )
                ) AND NOT EXISTS (
                    SELECT 1 FROM user_blocks b
                    WHERE (b.blocker_user_id = ? AND b.blocked_user_id = s.owner_user_id)
                        OR (b.blocker_user_id = s.owner_user_id AND b.blocked_user_id = ?)
                )
                """.formatted(SELECT_COLUMNS), this::map,
                viewerId, viewerId, locale, squadId, viewerId, viewerId,
                viewerId, viewerId, viewerId);
        return rows.stream().findFirst().orElseThrow(CasualSquadService::notFound);
    }

    private boolean hasSelectedActivity(UUID userId, String activitySlug) {
        Integer count = jdbcTemplate.queryForObject("""
                SELECT COUNT(*) FROM player_activities
                WHERE user_id = ? AND activity_slug = ?
                """, Integer.class, userId, activitySlug);
        return count != null && count > 0;
    }

    private CasualSquadResponse map(ResultSet resultSet, int rowNumber) throws SQLException {
        return new CasualSquadResponse(
                resultSet.getObject("id", UUID.class),
                resultSet.getObject("owner_user_id", UUID.class),
                resultSet.getString("owner_username"),
                resultSet.getString("activity_slug"),
                resultSet.getString("activity_name"),
                resultSet.getString("format_code"),
                resultSet.getString("name"),
                resultSet.getString("description"),
                resultSet.getInt("max_members"),
                resultSet.getInt("member_count"),
                CasualSquadStatus.valueOf(resultSet.getString("status")),
                CasualSquadViewerStatus.valueOf(resultSet.getString("viewer_status")),
                resultSet.getTimestamp("created_at").toInstant());
    }

    private static Timestamp timestamp(Instant value) {
        return Timestamp.from(value);
    }

    private static ResponseStatusException notFound() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, "Casual squad not found");
    }

    private record SquadLeaveState(UUID ownerId, CasualSquadStatus status, int maxMembers) {
    }
}
