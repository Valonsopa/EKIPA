package app.ekipa.api.moderation;

import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Reads the restrictions a user is under right now (a mute or a suspension that has not ended or been lifted). */
@Service
public class SanctionService {
    private final JdbcTemplate jdbcTemplate;
    private final Clock clock;

    public SanctionService(JdbcTemplate jdbcTemplate, Clock clock) {
        this.jdbcTemplate = jdbcTemplate;
        this.clock = clock;
    }

    public record Restrictions(Instant mutedUntil, Instant suspendedUntil) {
        public boolean suspended() {
            return suspendedUntil != null;
        }

        /** A suspended account is also muted. */
        public boolean muted() {
            return mutedUntil != null || suspendedUntil != null;
        }
    }

    @Transactional(readOnly = true)
    public Restrictions current(UUID userId) {
        // A sanction applies from the moment it is recorded (starts_at is that moment, kept for the record). It is
        // deliberately not compared with "now": the database may round starts_at up to the microsecond, which would
        // let a request in the same clock tick slip through.
        Timestamp now = Timestamp.from(clock.instant());
        Instant[] until = new Instant[2];
        jdbcTemplate.query("""
                SELECT sanction_type, MAX(ends_at) AS ends_at FROM user_sanctions
                WHERE user_id = ? AND lifted_at IS NULL AND ends_at > ?
                GROUP BY sanction_type
                """, resultSet -> {
            Instant endsAt = resultSet.getTimestamp("ends_at").toInstant();
            if ("MUTE".equals(resultSet.getString("sanction_type"))) {
                until[0] = endsAt;
            } else {
                until[1] = endsAt;
            }
        }, userId, now);
        return new Restrictions(until[0], until[1]);
    }
}
