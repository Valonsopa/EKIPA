package app.ekipa.api.admin;

import static app.ekipa.api.admin.AdminAuditLog.conflict;
import static app.ekipa.api.admin.AdminAuditLog.instant;
import static app.ekipa.api.admin.AdminAuditLog.notFound;

import app.ekipa.api.admin.AdminModels.AdminActionType;
import app.ekipa.api.admin.AdminModels.PostDetail;
import app.ekipa.api.admin.AdminModels.PostStatus;
import app.ekipa.api.admin.AdminModels.PostSummary;
import app.ekipa.api.admin.AdminModels.SubjectType;
import app.ekipa.api.availability.AvailabilityInvitationService;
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
 * Content in the admin panel: "Looking to Play" posts (T07). Staff list, filter and view posts and remove them. A
 * removed post is closed, its pending invitations are cancelled, and its author cannot reopen it.
 */
@Service
public class AdminContentService {
    private final JdbcTemplate jdbcTemplate;
    private final Clock clock;
    private final AdminAuthorizationService authorization;
    private final AvailabilityInvitationService invitations;
    private final AdminAuditLog audit;

    public AdminContentService(
            JdbcTemplate jdbcTemplate,
            Clock clock,
            AdminAuthorizationService authorization,
            AvailabilityInvitationService invitations,
            AdminAuditLog audit) {
        this.jdbcTemplate = jdbcTemplate;
        this.clock = clock;
        this.authorization = authorization;
        this.invitations = invitations;
        this.audit = audit;
    }

    /** Newest posts first. {@code query} matches the message or the author's username. */
    @Transactional(readOnly = true)
    public List<PostSummary> list(
            UUID actorId, String query, PostStatus status, String activitySlug, Integer limit, Integer offset) {
        authorization.requireModerator(actorId);
        StringBuilder where = new StringBuilder(" WHERE 1 = 1");
        List<Object> arguments = new ArrayList<>();
        String pattern = AdminAuditLog.contains(query);
        if (pattern != null) {
            where.append(" AND (LOWER(a.message) LIKE ? ESCAPE '\\' OR LOWER(p.username) LIKE ? ESCAPE '\\')");
            arguments.add(pattern);
            arguments.add(pattern);
        }
        if (status == PostStatus.REMOVED) {
            where.append(" AND a.removed_at IS NOT NULL");
        } else if (status != null) {
            where.append(" AND a.removed_at IS NULL AND a.status = ?");
            arguments.add(status.name());
        }
        if (activitySlug != null && !activitySlug.isBlank()) {
            where.append(" AND a.activity_slug = ?");
            arguments.add(activitySlug.trim());
        }
        arguments.add(AdminAuditLog.limit(limit));
        arguments.add(AdminAuditLog.offset(offset));
        return jdbcTemplate.query(POST_SELECT + where + " ORDER BY a.created_at DESC, a.id LIMIT ? OFFSET ?",
                AdminContentService::mapPost, arguments.toArray());
    }

    @Transactional(readOnly = true)
    public PostDetail get(UUID actorId, UUID postId) {
        authorization.requireModerator(actorId);
        return detail(postId);
    }

    @Transactional
    public PostDetail remove(UUID actorId, UUID postId, String rawReason) {
        authorization.requireModerator(actorId);
        String reason = AdminAuditLog.reason(rawReason);
        record Locked(UUID authorId, Timestamp removedAt) {}
        List<Locked> locked = jdbcTemplate.query(
                "SELECT user_id, removed_at FROM availability_posts WHERE id = ? FOR UPDATE",
                (rs, row) -> new Locked(rs.getObject("user_id", UUID.class), rs.getTimestamp("removed_at")), postId);
        if (locked.isEmpty()) {
            throw notFound("Post");
        }
        if (locked.get(0).removedAt() != null) {
            throw conflict("The post was already removed");
        }
        Instant now = clock.instant();
        jdbcTemplate.update("""
                UPDATE availability_posts
                SET status = CASE WHEN status = 'OPEN' THEN 'CLOSED' ELSE status END, removed_at = ?, updated_at = ?
                WHERE id = ?
                """, Timestamp.from(now), Timestamp.from(now), postId);
        invitations.cancelForAvailability(postId, now);
        audit.record(actorId, AdminActionType.POST_REMOVED, SubjectType.POST, postId, locked.get(0).authorId(),
                reason, now);
        return detail(postId);
    }

    private PostDetail detail(UUID postId) {
        PostSummary post = jdbcTemplate.query(POST_SELECT + " WHERE a.id = ?", AdminContentService::mapPost, postId)
                .stream().findFirst().orElseThrow(() -> notFound("Post"));
        return new PostDetail(post, audit.forSubject(SubjectType.POST, postId));
    }

    private static final String POST_SELECT = """
            SELECT a.id, a.user_id, p.username, a.activity_slug, a.mode, a.message, a.visibility, a.status,
                   a.expires_at, a.created_at, a.removed_at,
                   (SELECT COUNT(*) FROM moderation_reports r WHERE r.target_type = 'POST' AND r.target_id = a.id
                        AND r.status IN ('OPEN', 'UNDER_REVIEW')) AS open_reports
            FROM availability_posts a
            LEFT JOIN player_profiles p ON p.user_id = a.user_id
            """;

    private static PostSummary mapPost(ResultSet rs, int row) throws SQLException {
        Instant removedAt = instant(rs, "removed_at");
        return new PostSummary(
                rs.getObject("id", UUID.class),
                rs.getObject("user_id", UUID.class),
                rs.getString("username"),
                rs.getString("activity_slug"),
                rs.getString("mode"),
                rs.getString("message"),
                rs.getString("visibility"),
                removedAt != null ? PostStatus.REMOVED : PostStatus.valueOf(rs.getString("status")),
                instant(rs, "expires_at"),
                instant(rs, "created_at"),
                removedAt,
                rs.getInt("open_reports"));
    }
}
