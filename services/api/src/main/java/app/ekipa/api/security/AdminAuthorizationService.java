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
        Integer roleCount = jdbcTemplate.queryForObject("""
                SELECT COUNT(*) FROM user_roles
                WHERE user_id = ? AND role_code = 'SUPER_ADMIN'
                """, Integer.class, userId);
        if (roleCount == null || roleCount == 0) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Super-admin role required");
        }
    }
}
