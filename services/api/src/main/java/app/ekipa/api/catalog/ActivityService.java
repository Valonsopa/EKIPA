package app.ekipa.api.catalog;

import app.ekipa.api.error.ApiException;
import app.ekipa.api.error.ErrorCode;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

@Service
public class ActivityService {
    private static final String CATALOG_QUERY = """
            SELECT a.slug, a.icon_key, a.pilot, activity_text.name AS activity_name,
                   activity_text.description, f.code AS format_code, format_text.name AS format_name
            FROM activities a
            JOIN activity_translations activity_text
              ON activity_text.activity_slug = a.slug AND activity_text.locale = ?
            JOIN activity_formats f ON f.activity_slug = a.slug
            JOIN format_translations format_text
              ON format_text.activity_slug = f.activity_slug
             AND format_text.format_code = f.code
             AND format_text.locale = ?
            WHERE a.active = TRUE
            ORDER BY a.sort_order, f.sort_order
            """;

    private final JdbcTemplate jdbcTemplate;

    public ActivityService(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    public List<ActivityResponse> findAll(String locale) {
        Map<String, ActivityBuilder> activities = new LinkedHashMap<>();
        jdbcTemplate.query(CATALOG_QUERY, resultSet -> {
            String slug = resultSet.getString("slug");
            ActivityBuilder activity = activities.computeIfAbsent(slug, key ->
                    new ActivityBuilder(key, resultSetValue(resultSet, "activity_name"),
                            resultSetValue(resultSet, "description"),
                            resultSetValue(resultSet, "icon_key"),
                            resultSetBoolean(resultSet, "pilot")));
            activity.formats.add(new ActivityFormatResponse(
                    resultSet.getString("format_code"),
                    resultSet.getString("format_name")));
        }, locale, locale);
        return activities.values().stream().map(ActivityBuilder::build).toList();
    }

    public ActivityResponse findBySlug(String slug, String locale) {
        return findAll(locale).stream()
                .filter(activity -> activity.slug().equals(slug))
                .findFirst()
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, ErrorCode.NOT_FOUND, "Activity not found"));
    }

    private static String resultSetValue(java.sql.ResultSet resultSet, String column) {
        try {
            return resultSet.getString(column);
        } catch (java.sql.SQLException exception) {
            throw new IllegalStateException(exception);
        }
    }

    private static boolean resultSetBoolean(java.sql.ResultSet resultSet, String column) {
        try {
            return resultSet.getBoolean(column);
        } catch (java.sql.SQLException exception) {
            throw new IllegalStateException(exception);
        }
    }

    private static final class ActivityBuilder {
        private final String slug;
        private final String name;
        private final String description;
        private final String iconKey;
        private final boolean pilot;
        private final List<ActivityFormatResponse> formats = new ArrayList<>();

        private ActivityBuilder(String slug, String name, String description, String iconKey, boolean pilot) {
            this.slug = slug;
            this.name = name;
            this.description = description;
            this.iconKey = iconKey;
            this.pilot = pilot;
        }

        private ActivityResponse build() {
            return new ActivityResponse(slug, name, description, iconKey, pilot, List.copyOf(formats));
        }
    }
}
