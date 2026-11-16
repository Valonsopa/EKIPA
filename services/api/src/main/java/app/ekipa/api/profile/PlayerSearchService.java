package app.ekipa.api.profile;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class PlayerSearchService {
    private static final int MAX_RESULTS = 20;

    private final JdbcTemplate jdbcTemplate;

    public PlayerSearchService(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    @Transactional(readOnly = true)
    public List<PlayerSearchResponse> search(UUID searchingUserId, String query, String activitySlug) {
        return search(searchingUserId, query, activitySlug, null);
    }

    @Transactional(readOnly = true)
    public List<PlayerSearchResponse> search(
            UUID searchingUserId, String query, String activitySlug, String city) {
        String normalizedQuery = query == null ? "" : query.trim().toLowerCase(Locale.ROOT);
        if (normalizedQuery.length() < 2 || normalizedQuery.length() > 50) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Search query must be 2 to 50 characters");
        }
        String normalizedActivity = activitySlug == null || activitySlug.isBlank()
                ? null : activitySlug.trim().toLowerCase(Locale.ROOT);
        String normalizedCity = city == null || city.isBlank()
                ? null : city.trim().toLowerCase(Locale.ROOT);
        if (normalizedCity != null && normalizedCity.length() > 120) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "City filter must be at most 120 characters");
        }

        List<PlayerRecord> players = jdbcTemplate.query("""
                SELECT p.user_id, p.username, p.display_name, p.city, p.bio, p.locale
                FROM player_profiles p
                JOIN users u ON u.id = p.user_id
                WHERE u.email_verified = TRUE
                    AND (
                        p.visibility = 'PUBLIC'
                        OR (p.visibility = 'FRIENDS' AND EXISTS (
                            SELECT 1 FROM friendships f
                            WHERE (f.low_user_id = ? AND f.high_user_id = p.user_id)
                                OR (f.high_user_id = ? AND f.low_user_id = p.user_id)
                        ))
                    )
                    AND NOT EXISTS (
                        SELECT 1 FROM user_blocks b
                        WHERE (b.blocker_user_id = ? AND b.blocked_user_id = p.user_id)
                            OR (b.blocker_user_id = p.user_id AND b.blocked_user_id = ?)
                    )
                    AND (
                        POSITION(? IN LOWER(p.username)) > 0
                        OR POSITION(? IN LOWER(p.display_name)) > 0
                    )
                    AND (
                        CAST(? AS VARCHAR) IS NULL OR EXISTS (
                            SELECT 1 FROM player_activities pa
                            WHERE pa.user_id = p.user_id AND pa.activity_slug = CAST(? AS VARCHAR)
                        )
                    )
                    AND (
                        CAST(? AS VARCHAR) IS NULL
                        OR POSITION(? IN LOWER(COALESCE(p.city, ''))) > 0
                    )
                ORDER BY
                    CASE WHEN LOWER(p.username) = ? THEN 0
                         WHEN POSITION(? IN LOWER(p.username)) = 1 THEN 1
                         ELSE 2 END,
                    LOWER(p.username)
                LIMIT ?
                """,
                (resultSet, rowNumber) -> new PlayerRecord(
                        resultSet.getObject("user_id", UUID.class),
                        resultSet.getString("username"),
                        resultSet.getString("display_name"),
                        resultSet.getString("city"),
                        resultSet.getString("bio"),
                        resultSet.getString("locale")),
                searchingUserId,
                searchingUserId,
                searchingUserId,
                searchingUserId,
                normalizedQuery,
                normalizedQuery,
                normalizedActivity,
                normalizedActivity,
                normalizedCity,
                normalizedCity,
                normalizedQuery,
                normalizedQuery,
                MAX_RESULTS);
        if (players.isEmpty()) {
            return List.of();
        }

        String placeholders = String.join(",", java.util.Collections.nCopies(players.size(), "?"));
        List<Object> parameters = new ArrayList<>(players.size());
        players.forEach(player -> parameters.add(player.id()));
        var activityRows = jdbcTemplate.query("""
                SELECT user_id, activity_slug
                FROM player_activities
                WHERE user_id IN (%s)
                ORDER BY activity_slug
                """.formatted(placeholders),
                (resultSet, rowNumber) -> new ActivityRecord(
                        resultSet.getObject("user_id", UUID.class),
                        resultSet.getString("activity_slug")),
                parameters.toArray());
        var activitiesByPlayer = new java.util.HashMap<UUID, List<String>>();
        activityRows.forEach(row ->
                activitiesByPlayer.computeIfAbsent(row.userId(), ignored -> new ArrayList<>()).add(row.slug()));

        return players.stream()
                .map(player -> new PlayerSearchResponse(
                        player.id(),
                        player.username(),
                        player.displayName(),
                        player.city(),
                        player.bio(),
                        player.locale(),
                        List.copyOf(activitiesByPlayer.getOrDefault(player.id(), List.of()))))
                .toList();
    }

    private record PlayerRecord(
            UUID id,
            String username,
            String displayName,
            String city,
            String bio,
            String locale) {
    }

    private record ActivityRecord(UUID userId, String slug) {
    }
}
