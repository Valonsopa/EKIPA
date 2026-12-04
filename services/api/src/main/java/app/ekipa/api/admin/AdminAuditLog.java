package app.ekipa.api.admin;

import app.ekipa.api.error.ApiException;
import app.ekipa.api.error.ErrorCode;
import app.ekipa.api.admin.AdminModels.AdminActionType;
import app.ekipa.api.admin.AdminModels.AuditEntry;
import app.ekipa.api.admin.AdminModels.AuditSource;
import app.ekipa.api.admin.AdminModels.SubjectType;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * Writes and reads the audit trail of admin actions. Every admin write is audited in the same transaction as the
 * change: suspensions in the T06 moderation audit log ({@code moderation_actions}, with a {@code user_sanctions}
 * row), everything else in {@code admin_actions}.
 */
@Component
class AdminAuditLog {
    /** At most this many entries of each log are shown for one user, post, match or tournament. */
    static final int HISTORY_LIMIT = 100;

    private final JdbcTemplate jdbcTemplate;

    AdminAuditLog(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    /** A suspension without a report: an audit entry and the sanction that enforcement and appeals rely on. */
    void recordSuspension(UUID actorId, UUID userId, String reason, Instant now, Instant endsAt) {
        UUID actionId = UUID.randomUUID();
        jdbcTemplate.update("""
                INSERT INTO moderation_actions
                    (id, report_id, appeal_id, actor_user_id, target_user_id, action, reason, sanction_ends_at,
                     occurred_at)
                VALUES (?, NULL, NULL, ?, ?, 'SUSPEND', ?, ?, ?)
                """, actionId, actorId, userId, reason, Timestamp.from(endsAt), Timestamp.from(now));
        jdbcTemplate.update("""
                INSERT INTO user_sanctions (id, user_id, action_id, sanction_type, starts_at, ends_at)
                VALUES (?, ?, ?, 'SUSPEND', ?, ?)
                """, UUID.randomUUID(), userId, actionId, Timestamp.from(now), Timestamp.from(endsAt));
    }

    void record(
            UUID actorId,
            AdminActionType action,
            SubjectType subjectType,
            UUID subjectId,
            UUID targetUserId,
            String reason,
            Instant now) {
        jdbcTemplate.update("""
                INSERT INTO admin_actions
                    (id, actor_user_id, action, subject_type, subject_id, target_user_id, reason, occurred_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """, UUID.randomUUID(), actorId, action.name(), subjectType.name(), subjectId, targetUserId, reason,
                Timestamp.from(now));
    }

    /** Everything done to or about a user, newest first: moderation decisions and admin actions together. */
    List<AuditEntry> forUser(UUID userId) {
        List<AuditEntry> entries = new ArrayList<>(jdbcTemplate.query("""
                SELECT a.id, a.action, a.actor_user_id, p.username AS actor_username, a.target_user_id, a.reason,
                       a.sanction_ends_at, a.occurred_at
                FROM moderation_actions a
                LEFT JOIN player_profiles p ON p.user_id = a.actor_user_id
                WHERE a.target_user_id = ?
                ORDER BY a.occurred_at DESC, a.event_seq DESC
                LIMIT %d
                """.formatted(HISTORY_LIMIT), (rs, row) -> new AuditEntry(
                rs.getObject("id", UUID.class),
                AuditSource.MODERATION,
                rs.getString("action"),
                rs.getObject("actor_user_id", UUID.class),
                rs.getString("actor_username"),
                SubjectType.USER,
                rs.getObject("target_user_id", UUID.class),
                rs.getObject("target_user_id", UUID.class),
                rs.getString("reason"),
                instant(rs, "sanction_ends_at"),
                instant(rs, "occurred_at")), userId));
        entries.addAll(jdbcTemplate.query(ADMIN_SELECT + """
                 WHERE a.target_user_id = ? ORDER BY a.occurred_at DESC, a.event_seq DESC LIMIT %d
                """.formatted(HISTORY_LIMIT), AdminAuditLog::mapAdminAction, userId));
        entries.sort(Comparator.comparing(AuditEntry::occurredAt).reversed());
        return entries;
    }

    /** Admin actions on one post, match or tournament, newest first. */
    List<AuditEntry> forSubject(SubjectType type, UUID subjectId) {
        return jdbcTemplate.query(ADMIN_SELECT + """
                 WHERE a.subject_type = ? AND a.subject_id = ? ORDER BY a.occurred_at DESC, a.event_seq DESC LIMIT %d
                """.formatted(HISTORY_LIMIT), AdminAuditLog::mapAdminAction, type.name(), subjectId);
    }

    private static final String ADMIN_SELECT = """
            SELECT a.*, p.username AS actor_username
            FROM admin_actions a
            LEFT JOIN player_profiles p ON p.user_id = a.actor_user_id
            """;

    private static AuditEntry mapAdminAction(ResultSet rs, int row) throws SQLException {
        return new AuditEntry(
                rs.getObject("id", UUID.class),
                AuditSource.ADMIN,
                rs.getString("action"),
                rs.getObject("actor_user_id", UUID.class),
                rs.getString("actor_username"),
                SubjectType.valueOf(rs.getString("subject_type")),
                rs.getObject("subject_id", UUID.class),
                rs.getObject("target_user_id", UUID.class),
                rs.getString("reason"),
                null,
                instant(rs, "occurred_at"));
    }

    // ---- Helpers shared by the admin services ----

    /** A reason of 5 to 500 characters, trimmed (the request is validated too; this also rejects blank padding). */
    static String reason(String reason) {
        String trimmed = reason == null ? "" : reason.trim();
        if (trimmed.length() < 5 || trimmed.length() > 500) {
            throw new ApiException(HttpStatus.BAD_REQUEST, ErrorCode.BAD_REQUEST, "A reason of 5 to 500 characters is required");
        }
        return trimmed;
    }

    /** A case-insensitive "contains" pattern for {@code LOWER(column) LIKE ? ESCAPE '\'}, or null for no filter. */
    static String contains(String query) {
        if (query == null || query.isBlank()) {
            return null;
        }
        String escaped = query.trim().toLowerCase(java.util.Locale.ROOT)
                .replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
        return "%" + escaped + "%";
    }

    /** PROPOSED page size: 50 rows by default, at most 100. */
    static int limit(Integer limit) {
        return limit == null ? 50 : Math.max(1, Math.min(100, limit));
    }

    static int offset(Integer offset) {
        return offset == null ? 0 : Math.max(0, Math.min(100_000, offset));
    }

    static Instant instant(ResultSet rs, String column) throws SQLException {
        Timestamp value = rs.getTimestamp(column);
        return value == null ? null : value.toInstant();
    }

    static ApiException notFound(String what) {
        return new ApiException(HttpStatus.NOT_FOUND, ErrorCode.NOT_FOUND, what + " not found");
    }

    static ApiException conflict(String detail) {
        return new ApiException(HttpStatus.CONFLICT, ErrorCode.CONFLICT, detail);
    }
}
