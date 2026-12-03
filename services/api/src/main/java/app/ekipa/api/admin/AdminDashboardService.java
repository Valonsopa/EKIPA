package app.ekipa.api.admin;

import app.ekipa.api.admin.AdminModels.Dashboard;
import app.ekipa.api.security.AdminAuthorizationService;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** The counts on the admin dashboard (T07): what needs attention and how the platform is used. */
@Service
public class AdminDashboardService {
    private final JdbcTemplate jdbcTemplate;
    private final Clock clock;
    private final AdminAuthorizationService authorization;

    public AdminDashboardService(JdbcTemplate jdbcTemplate, Clock clock, AdminAuthorizationService authorization) {
        this.jdbcTemplate = jdbcTemplate;
        this.clock = clock;
        this.authorization = authorization;
    }

    @Transactional(readOnly = true)
    public Dashboard dashboard(UUID actorId) {
        authorization.requireModerator(actorId);
        Instant now = clock.instant();
        Timestamp at = Timestamp.from(now);
        return new Dashboard(
                count("SELECT COUNT(*) FROM users WHERE deleted_at IS NULL"),
                count("SELECT COUNT(*) FROM users WHERE deleted_at IS NULL AND created_at >= ?",
                        Timestamp.from(now.minus(Duration.ofDays(7)))),
                count("""
                        SELECT COUNT(DISTINCT user_id) FROM user_sanctions
                        WHERE sanction_type = 'SUSPEND' AND lifted_at IS NULL AND ends_at > ?
                        """, at),
                count("""
                        SELECT COUNT(DISTINCT user_id) FROM user_sanctions
                        WHERE sanction_type = 'MUTE' AND lifted_at IS NULL AND ends_at > ?
                        """, at),
                count("SELECT COUNT(*) FROM account_deletion_requests WHERE status = 'PENDING'"),
                count("SELECT COUNT(*) FROM moderation_reports WHERE status IN ('OPEN', 'UNDER_REVIEW')"),
                count("SELECT COUNT(*) FROM moderation_appeals WHERE status = 'OPEN'"),
                count("""
                        SELECT COUNT(*) FROM availability_posts
                        WHERE status = 'OPEN' AND removed_at IS NULL AND expires_at > ?
                        """, at),
                count("SELECT COUNT(*) FROM matches WHERE status IN ('OPEN', 'FULL') AND start_at > ?", at),
                count("SELECT COUNT(*) FROM tournaments WHERE status <> 'COMPLETED' AND cancelled_at IS NULL"),
                count("SELECT COUNT(*) FROM result_disputes WHERE status IN ('OPEN', 'UNDER_REVIEW')"),
                now);
    }

    private long count(String sql, Object... arguments) {
        Long value = jdbcTemplate.queryForObject(sql, Long.class, arguments);
        return value == null ? 0 : value;
    }
}
