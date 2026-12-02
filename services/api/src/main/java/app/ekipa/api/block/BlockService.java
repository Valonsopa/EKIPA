package app.ekipa.api.block;

import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

/**
 * The single place that decides whether two users are separated by a block (AC-09, AC-11).
 *
 * <p>A block always works in both directions: if either user blocked the other, they are hidden from
 * each other and cannot interact. Feature code must not query {@code user_blocks} itself. It either calls
 * {@link #isBlocked(UUID, UUID)} or writes {@code NOT_BLOCKED(a, b)} inside its SQL and passes the SQL
 * through {@link #sql(String)}, which expands the macro into the shared {@code NOT EXISTS} clause.
 *
 * <p>Each argument of {@code NOT_BLOCKED} is a column expression or a {@code ?} bind parameter. The
 * expansion keeps the bind parameters in the order they are written, twice:
 * {@code NOT_BLOCKED(?, t.owner_user_id)} needs the viewer id bound two times.
 */
@Service
public class BlockService {
    private static final Pattern MACRO = Pattern.compile("NOT_BLOCKED\\(\\s*([^,()]+?)\\s*,\\s*([^,()]+?)\\s*\\)");

    private final JdbcTemplate jdbcTemplate;

    public BlockService(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    /** True when either user has blocked the other. */
    public boolean isBlocked(UUID firstUserId, UUID secondUserId) {
        Integer count = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM user_blocks ub WHERE " + pairCondition("?", "?"),
                Integer.class, firstUserId, secondUserId, secondUserId, firstUserId);
        return count != null && count > 0;
    }

    /** Expands every {@code NOT_BLOCKED(a, b)} in the given SQL into the shared two-way block filter. */
    public static String sql(String query) {
        Matcher matcher = MACRO.matcher(query);
        StringBuilder expanded = new StringBuilder();
        while (matcher.find()) {
            matcher.appendReplacement(expanded,
                    Matcher.quoteReplacement(notBlocked(matcher.group(1), matcher.group(2))));
        }
        matcher.appendTail(expanded);
        return expanded.toString();
    }

    /**
     * The SQL condition "no block exists between {@code first} and {@code second}", in either direction.
     * Bind parameters appear in this order: first, second, second, first.
     */
    public static String notBlocked(String first, String second) {
        return "NOT EXISTS (SELECT 1 FROM user_blocks ub WHERE " + pairCondition(first, second) + ")";
    }

    private static String pairCondition(String first, String second) {
        return "(ub.blocker_user_id = " + first + " AND ub.blocked_user_id = " + second + ")"
                + " OR (ub.blocker_user_id = " + second + " AND ub.blocked_user_id = " + first + ")";
    }
}
