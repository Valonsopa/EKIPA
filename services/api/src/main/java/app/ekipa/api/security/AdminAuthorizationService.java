package app.ekipa.api.security;

import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

@Service
public class AdminAuthorizationService {
    private final JdbcTemplate jdbcTemplate;

    public AdminAuthorizationService(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    public void requireSuperAdmin(UUID userId) {
        if (!isSuperAdmin(userId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Super-admin role required");
        }
    }

    /** Moderation (AC-19) is open to moderators and super admins, and to nobody else. */
    public void requireModerator(UUID userId) {
        Integer roleCount = jdbcTemplate.queryForObject("""
                SELECT COUNT(*) FROM user_roles
                WHERE user_id = ? AND role_code IN ('MODERATOR', 'SUPER_ADMIN')
                """, Integer.class, userId);
        if (roleCount == null || roleCount == 0) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Moderator role required");
        }
    }

    public boolean isSuperAdmin(UUID userId) {
        Integer roleCount = jdbcTemplate.queryForObject("""
                SELECT COUNT(*) FROM user_roles
                WHERE user_id = ? AND role_code = 'SUPER_ADMIN'
                """, Integer.class, userId);
        return roleCount != null && roleCount > 0;
    }
}
