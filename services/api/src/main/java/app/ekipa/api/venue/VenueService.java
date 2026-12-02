package app.ekipa.api.venue;

import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

/** Venue directory search. Venues are places, not people, so block rules do not apply to them. */
@Service
public class VenueService {
    public static final int DEFAULT_PAGE_SIZE = 20;
    public static final int MAX_PAGE_SIZE = 50;
    private static final int MAX_PAGE = 1000;

    private static final String FILTER = """
            FROM venues v
            WHERE v.active = TRUE
              AND (CAST(? AS VARCHAR) IS NULL OR EXISTS (
                  SELECT 1 FROM venue_activities va
                  WHERE va.venue_id = v.id AND va.activity_slug = CAST(? AS VARCHAR)))
              AND (CAST(? AS VARCHAR) IS NULL OR POSITION(CAST(? AS VARCHAR) IN LOWER(v.city)) > 0)
              AND (CAST(? AS VARCHAR) IS NULL
                   OR POSITION(CAST(? AS VARCHAR) IN LOWER(v.name)) > 0
                   OR POSITION(CAST(? AS VARCHAR) IN LOWER(v.address)) > 0
                   OR POSITION(CAST(? AS VARCHAR) IN LOWER(v.city)) > 0)
            """;

    private final JdbcTemplate jdbcTemplate;

    public VenueService(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    /**
     * Searches active venues. {@code query} matches the name, address or city; {@code city} and
     * {@code activitySlug} narrow the results. Results are ordered by name, then id, so pages are stable.
     */
    @Transactional(readOnly = true)
    public VenuePageResponse search(String query, String activitySlug, String city, int page, int size) {
        String normalizedQuery = normalize(query);
        if (normalizedQuery != null && (normalizedQuery.length() < 2 || normalizedQuery.length() > 50)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Search query must be 2 to 50 characters");
        }
        String normalizedActivity = normalize(activitySlug);
        String normalizedCity = normalize(city);
        if (normalizedCity != null && normalizedCity.length() > 120) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "City filter must be at most 120 characters");
        }
        if (page < 0 || page > MAX_PAGE) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Page must be 0 to " + MAX_PAGE);
        }
        if (size < 1 || size > MAX_PAGE_SIZE) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Page size must be 1 to " + MAX_PAGE_SIZE);
        }
        Object[] filterArgs = {
                normalizedActivity, normalizedActivity,
                normalizedCity, normalizedCity,
                normalizedQuery, normalizedQuery, normalizedQuery, normalizedQuery};
        Long total = jdbcTemplate.queryForObject("SELECT COUNT(*) " + FILTER, Long.class, filterArgs);
        long totalItems = total == null ? 0 : total;

        List<Object> pageArgs = new ArrayList<>(java.util.Arrays.asList(filterArgs));
        pageArgs.add(size);
        pageArgs.add((long) page * size);
        List<VenueRow> rows = jdbcTemplate.query(
                "SELECT v.id, v.name, v.city, v.address, v.latitude, v.longitude " + FILTER
                        + " ORDER BY LOWER(v.name), v.id LIMIT ? OFFSET ?",
                (resultSet, rowNumber) -> new VenueRow(
                        resultSet.getObject("id", UUID.class),
                        resultSet.getString("name"),
                        resultSet.getString("city"),
                        resultSet.getString("address"),
                        resultSet.getBigDecimal("latitude"),
                        resultSet.getBigDecimal("longitude")),
                pageArgs.toArray());
        Map<UUID, List<String>> activities = activitiesFor(rows);
        List<VenueResponse> items = rows.stream()
                .map(row -> new VenueResponse(row.id(), row.name(), row.city(), row.address(),
                        row.latitude(), row.longitude(), activities.getOrDefault(row.id(), List.of())))
                .toList();
        return new VenuePageResponse(items, page, size, totalItems, (long) (page + 1) * size < totalItems);
    }

    private Map<UUID, List<String>> activitiesFor(List<VenueRow> rows) {
        if (rows.isEmpty()) {
            return Map.of();
        }
        String placeholders = String.join(",", Collections.nCopies(rows.size(), "?"));
        Map<UUID, List<String>> activities = new HashMap<>();
        jdbcTemplate.query("""
                SELECT venue_id, activity_slug FROM venue_activities
                WHERE venue_id IN (%s)
                ORDER BY activity_slug
                """.formatted(placeholders),
                resultSet -> {
                    activities.computeIfAbsent(resultSet.getObject("venue_id", UUID.class), ignored -> new ArrayList<>())
                            .add(resultSet.getString("activity_slug"));
                },
                rows.stream().map(VenueRow::id).toArray());
        return activities;
    }

    private static String normalize(String value) {
        return value == null || value.isBlank() ? null : value.trim().toLowerCase(Locale.ROOT);
    }

    private record VenueRow(
            UUID id,
            String name,
            String city,
            String address,
            java.math.BigDecimal latitude,
            java.math.BigDecimal longitude) {
    }
}
