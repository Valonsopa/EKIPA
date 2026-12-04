package app.ekipa.api.security;

import app.ekipa.api.error.ApiException;
import app.ekipa.api.error.ErrorCode;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

@Service
public class AdminAuthorizationService {
    private final JdbcTemplate jdbcTemplate;

    public AdminAuthorizationService(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    public void requireSuperAdmin(UUID userId) {
        if (!isSuperAdmin(userId)) {
            throw new ApiException(HttpStatus.FORBIDDEN, ErrorCode.FORBIDDEN, "Super-admin role required");
        }
    }

    /** Moderation (AC-19) is open to moderators and super admins, and to nobody else. */
    public void requireModerator(UUID userId) {
        if (!isStaff(userId)) {
            throw new ApiException(HttpStatus.FORBIDDEN, ErrorCode.FORBIDDEN, "Moderator role required");
        }
    }

    /** True for moderators and super admins: the people who may use the admin panel and read the metrics. */
    public boolean isStaff(UUID userId) {
        Integer roleCount = jdbcTemplate.queryForObject("""
                SELECT COUNT(*) FROM user_roles
                WHERE user_id = ? AND role_code IN ('MODERATOR', 'SUPER_ADMIN')
                """, Integer.class, userId);
        return roleCount != null && roleCount > 0;
    }

    public boolean isSuperAdmin(UUID userId) {
        Integer roleCount = jdbcTemplate.queryForObject("""
                SELECT COUNT(*) FROM user_roles
                WHERE user_id = ? AND role_code = 'SUPER_ADMIN'
                """, Integer.class, userId);
        return roleCount != null && roleCount > 0;
    }
}
