package app.ekipa.api.availability;

import java.time.Clock;
import java.time.Instant;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AvailabilityExpiryService {
    private final JdbcTemplate jdbcTemplate;
    private final Clock clock;

    public AvailabilityExpiryService(JdbcTemplate jdbcTemplate, Clock clock) {
        this.jdbcTemplate = jdbcTemplate;
        this.clock = clock;
    }

    @Scheduled(fixedDelayString = "${app.availability.expiry-check-ms:60000}")
    @Transactional
    public void expireDuePosts() {
        Instant now = clock.instant();
        java.sql.Timestamp timestamp = java.sql.Timestamp.from(now);
        jdbcTemplate.update("""
                UPDATE availability_posts SET status = 'EXPIRED', updated_at = ?
                WHERE status = 'OPEN' AND expires_at <= ?
                """, timestamp, timestamp);
        jdbcTemplate.update("""
                UPDATE availability_invitations SET status = 'CANCELLED', updated_at = ?
                WHERE status = 'PENDING' AND availability_id IN (
                    SELECT id FROM availability_posts WHERE status = 'EXPIRED'
                )
                """, timestamp);
    }
}
