package app.ekipa.api.search;

import app.ekipa.api.block.BlockService;
import app.ekipa.api.catalog.ActivityResponse;
import app.ekipa.api.catalog.ActivityService;
import app.ekipa.api.availability.AvailabilityMode;
import app.ekipa.api.profile.PlayerSearchResponse;
import app.ekipa.api.profile.PlayerSearchService;
import app.ekipa.api.venue.VenueResponse;
import app.ekipa.api.venue.VenueService;
import java.time.Clock;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class SearchService {
    private static final int MAX_RESULTS = 20;

    private final ActivityService activityService;
    private final PlayerSearchService playerSearchService;
    private final VenueService venueService;
    private final JdbcTemplate jdbcTemplate;
    private final Clock clock;

    public SearchService(
            ActivityService activityService,
            PlayerSearchService playerSearchService,
            VenueService venueService,
            JdbcTemplate jdbcTemplate,
            Clock clock) {
        this.activityService = activityService;
        this.playerSearchService = playerSearchService;
        this.venueService = venueService;
        this.jdbcTemplate = jdbcTemplate;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public List<SearchResult> search(
            UUID userId,
            String query,
            SearchResultType type,
            String activitySlug,
            String city,
            AvailabilityMode availabilityMode,
            String locale) {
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
        List<SearchResult> results = new ArrayList<>();

        if (type == null || type == SearchResultType.ACTIVITY) {
            for (ActivityResponse activity : activityService.findAll(locale)) {
                if (contains(activity.slug(), normalizedQuery)
                        || contains(activity.name(), normalizedQuery)
                        || contains(activity.description(), normalizedQuery)) {
                    results.add(new SearchResult(
                            SearchResultType.ACTIVITY,
                            activity.slug(),
                            activity.name(),
                            activity.description(),
                            activity.slug(),
                            null,
                            null,
                            null,
                            null,
                            null,
                            List.of(),
                            null,
                            null,
                            null,
                            null,
                            null,
                            null,
                            null,
                            null));
                }
            }
        }

        if (type == null || type == SearchResultType.PLAYER) {
            for (PlayerSearchResponse player : playerSearchService.search(
                    userId, normalizedQuery, normalizedActivity, normalizedCity)) {
                results.add(new SearchResult(
                        SearchResultType.PLAYER,
                        player.id().toString(),
                        player.displayName(),
                        "@" + player.username(),
                        normalizedActivity,
                        player.username(),
                        player.city(),
                        player.bio(),
                        null,
                        null,
                        player.activitySlugs(),
                        null,
                        null,
                        null,
                        null,
                        null,
                        null,
                        null,
                        null));
            }
        }

        if (type == null || type == SearchResultType.AVAILABILITY) {
            results.addAll(searchAvailability(
                    userId, normalizedQuery, normalizedActivity, normalizedCity, availabilityMode, locale));
        }

        if (type == null || type == SearchResultType.MATCH) {
            results.addAll(searchMatches(userId, normalizedQuery, normalizedActivity, locale));
        }

        if (type == null || type == SearchResultType.TEAM) {
            results.addAll(searchTeams(userId, normalizedQuery, normalizedActivity, locale));
        }

        if (type == null || type == SearchResultType.VENUE) {
            for (VenueResponse venue : venueService.search(
                    normalizedQuery, normalizedActivity, normalizedCity, 0, MAX_RESULTS).items()) {
                results.add(new SearchResult(
                        SearchResultType.VENUE,
                        venue.id().toString(),
                        venue.name(),
                        venue.address(),
                        normalizedActivity,
                        null,
                        venue.city(),
                        null,
                        null,
                        null,
                        venue.activitySlugs(),
                        null,
                        null,
                        null,
                        null,
                        null,
                        null,
                        null,
                        null));
            }
        }

        return results.stream()
                .sorted(Comparator
                        .comparingInt((SearchResult result) -> relevance(result, normalizedQuery))
                        .thenComparing(result -> result.type().ordinal())
                        .thenComparing(result -> result.title().toLowerCase(Locale.ROOT)))
                .limit(MAX_RESULTS)
                .toList();
    }

    private List<SearchResult> searchTeams(UUID userId, String query, String activitySlug, String locale) {
        return jdbcTemplate.query(BlockService.sql("""
                SELECT t.id, t.name, t.description, t.activity_slug, a.name AS activity_name,
                       p.username, p.city,
                       (SELECT MAX(ta.mode) FROM team_availability ta
                        WHERE ta.team_id = t.id AND ta.status = 'OPEN' AND ta.expires_at > ?
                          AND (ta.available_until IS NULL OR ta.available_until > ?)) AS availability_mode
                FROM official_teams t
                JOIN player_profiles p ON p.user_id = t.owner_user_id
                JOIN activity_translations a ON a.activity_slug = t.activity_slug AND a.locale = ?
                WHERE t.status IN ('PENDING', 'ACTIVE')
                  AND (t.owner_user_id = ? OR p.visibility = 'PUBLIC' OR (
                      p.visibility = 'FRIENDS' AND EXISTS (
                          SELECT 1 FROM friendships f
                          WHERE (f.low_user_id = ? AND f.high_user_id = t.owner_user_id)
                             OR (f.high_user_id = ? AND f.low_user_id = t.owner_user_id)
                  )))
                  AND NOT_BLOCKED(?, t.owner_user_id)
                  AND (CAST(? AS VARCHAR) IS NULL OR t.activity_slug = CAST(? AS VARCHAR))
                  AND (POSITION(? IN LOWER(t.name)) > 0
                       OR POSITION(? IN LOWER(COALESCE(t.description, ''))) > 0
                       OR POSITION(? IN LOWER(t.activity_slug)) > 0
                       OR POSITION(? IN LOWER(a.name)) > 0
                       OR POSITION(? IN LOWER(p.username)) > 0)
                ORDER BY CASE WHEN t.status = 'ACTIVE' THEN 0 ELSE 1 END, t.created_at DESC
                LIMIT 20
                """),
                (rs, row) -> new SearchResult(
                        SearchResultType.TEAM,
                        rs.getObject("id", UUID.class).toString(),
                        rs.getString("name"),
                        rs.getString("activity_name"),
                        rs.getString("activity_slug"),
                        rs.getString("username"),
                        rs.getString("city"),
                        rs.getString("description"),
                        rs.getString("availability_mode"),
                        rs.getString("description"),
                        List.of(rs.getString("activity_slug")),
                        null, null, null, null, null, null, null, null),
                java.sql.Timestamp.from(clock.instant()), java.sql.Timestamp.from(clock.instant()),
                locale, userId, userId, userId, userId, userId,
                activitySlug, activitySlug, query, query, query, query, query);
    }

    private List<SearchResult> searchAvailability(
            UUID userId,
            String query,
            String activitySlug,
            String city,
            AvailabilityMode availabilityMode,
            String locale) {
        return jdbcTemplate.query(BlockService.sql("""
                SELECT a.id, a.user_id, p.username, p.display_name,
                       CASE WHEN p.visibility = 'PUBLIC' THEN p.city ELSE NULL END AS city,
                       a.activity_slug, t.name AS activity_name,
                       a.mode, a.message, a.available_from, a.available_until, a.platform
                FROM availability_posts a
                JOIN player_profiles p ON p.user_id = a.user_id
                JOIN activity_translations t ON t.activity_slug = a.activity_slug AND t.locale = ?
                WHERE a.user_id <> ?
                    AND a.status = 'OPEN' AND a.expires_at > ?
                    AND (a.available_until IS NULL OR a.available_until > ?)
                    AND (a.visibility = 'PUBLIC' OR (
                        a.visibility = 'FRIENDS' AND EXISTS (
                            SELECT 1 FROM friendships f
                            WHERE (f.low_user_id = ? AND f.high_user_id = a.user_id)
                                OR (f.high_user_id = ? AND f.low_user_id = a.user_id)
                        )
                    ))
                    AND NOT_BLOCKED(?, a.user_id)
                    AND (CAST(? AS VARCHAR) IS NULL OR a.activity_slug = CAST(? AS VARCHAR))
                    AND (
                        CAST(? AS VARCHAR) IS NULL
                        OR (p.visibility = 'PUBLIC'
                            AND POSITION(? IN LOWER(COALESCE(p.city, ''))) > 0)
                    )
                    AND (CAST(? AS VARCHAR) IS NULL OR a.mode = CAST(? AS VARCHAR))
                    AND (
                        POSITION(? IN LOWER(p.username)) > 0
                        OR POSITION(? IN LOWER(p.display_name)) > 0
                        OR POSITION(? IN LOWER(a.message)) > 0
                        OR POSITION(? IN LOWER(a.activity_slug)) > 0
                        OR POSITION(? IN LOWER(t.name)) > 0
                        OR POSITION(? IN LOWER(COALESCE(a.platform, ''))) > 0
                    )
                ORDER BY a.expires_at, LOWER(p.username)
                LIMIT 20
                """),
                (resultSet, rowNumber) -> new SearchResult(
                        SearchResultType.AVAILABILITY,
                        resultSet.getObject("id", UUID.class).toString(),
                        resultSet.getString("display_name"),
                        resultSet.getString("activity_name"),
                        resultSet.getString("activity_slug"),
                        resultSet.getString("username"),
                        resultSet.getString("city"),
                        null,
                        resultSet.getString("mode"),
                        resultSet.getString("message"),
                        List.of(),
                        timestamp(resultSet, "available_from"),
                        timestamp(resultSet, "available_until"),
                        resultSet.getString("platform"),
                        null,
                        null,
                        null,
                        null,
                        null),
                locale,
                userId,
                java.sql.Timestamp.from(clock.instant()),
                java.sql.Timestamp.from(clock.instant()),
                userId,
                userId,
                userId,
                userId,
                activitySlug,
                activitySlug,
                city,
                city,
                availabilityMode == null ? null : availabilityMode.name(),
                availabilityMode == null ? null : availabilityMode.name(),
                query,
                query,
                query,
                query,
                query,
                query);
    }

    private List<SearchResult> searchMatches(UUID userId, String query, String activitySlug, String locale) {
        return jdbcTemplate.query(BlockService.sql("""
                SELECT m.id, m.title, m.description, m.activity_slug, t.name AS activity_name,
                       p.username, m.start_at, m.end_at, m.max_players,
                       (SELECT COUNT(*) FROM match_participants mp WHERE mp.match_id = m.id) AS participant_count,
                       (SELECT COUNT(*) FROM match_waitlist mw
                        WHERE mw.match_id = m.id AND mw.offer_expires_at > CURRENT_TIMESTAMP) AS offered_count
                FROM matches m
                JOIN player_profiles p ON p.user_id = m.owner_id
                JOIN activity_translations t ON t.activity_slug = m.activity_slug AND t.locale = ?
                WHERE m.status IN ('OPEN', 'FULL') AND m.start_at > ?
                    AND (m.owner_id = ? OR p.visibility = 'PUBLIC' OR (
                        p.visibility = 'FRIENDS' AND EXISTS (
                            SELECT 1 FROM friendships f
                            WHERE (f.low_user_id = ? AND f.high_user_id = m.owner_id)
                                OR (f.high_user_id = ? AND f.low_user_id = m.owner_id)
                        )
                    ))
                    AND (m.owner_id = ? OR NOT_BLOCKED(?, m.owner_id))
                    AND (CAST(? AS VARCHAR) IS NULL OR m.activity_slug = CAST(? AS VARCHAR))
                    AND (
                        POSITION(? IN LOWER(m.title)) > 0
                        OR POSITION(? IN LOWER(COALESCE(m.description, ''))) > 0
                        OR POSITION(? IN LOWER(m.activity_slug)) > 0
                        OR POSITION(? IN LOWER(t.name)) > 0
                        OR POSITION(? IN LOWER(p.username)) > 0
                        OR POSITION(? IN LOWER(p.display_name)) > 0
                    )
                ORDER BY m.start_at, LOWER(m.title)
                LIMIT 20
                """),
                (resultSet, rowNumber) -> {
                    int maxPlayers = resultSet.getInt("max_players");
                    int participantCount = resultSet.getInt("participant_count");
                    int offeredCount = resultSet.getInt("offered_count");
                    return new SearchResult(
                            SearchResultType.MATCH,
                            resultSet.getObject("id", UUID.class).toString(),
                            resultSet.getString("title"),
                            resultSet.getString("activity_name"),
                            resultSet.getString("activity_slug"),
                            resultSet.getString("username"),
                            null,
                            null,
                            null,
                            resultSet.getString("description"),
                            List.of(resultSet.getString("activity_slug")),
                            null,
                            null,
                            null,
                            resultSet.getTimestamp("start_at").toInstant(),
                            resultSet.getTimestamp("end_at").toInstant(),
                            maxPlayers,
                            participantCount,
                            Math.max(maxPlayers - participantCount - offeredCount, 0));
                },
                locale,
                java.sql.Timestamp.from(clock.instant()),
                userId,
                userId,
                userId,
                userId,
                userId,
                userId,
                activitySlug,
                activitySlug,
                query,
                query,
                query,
                query,
                query,
                query);
    }

    private static java.time.Instant timestamp(java.sql.ResultSet resultSet, String column)
            throws java.sql.SQLException {
        java.sql.Timestamp value = resultSet.getTimestamp(column);
        return value == null ? null : value.toInstant();
    }

    private static int relevance(SearchResult result, String query) {
        String title = result.title().toLowerCase(Locale.ROOT);
        String subtitle = result.subtitle() == null ? "" : result.subtitle().toLowerCase(Locale.ROOT);
        if (title.equals(query) || subtitle.equals(query)) return 0;
        if (title.startsWith(query) || subtitle.startsWith(query)) return 1;
        if (title.contains(query) || subtitle.contains(query)) return 2;
        return 3;
    }

    private static boolean contains(String value, String query) {
        return value != null && value.toLowerCase(Locale.ROOT).contains(query);
    }
}
