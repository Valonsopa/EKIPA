package app.ekipa.api.catalog;

import java.util.List;
import java.util.Locale;
import java.util.Optional;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * The geographic catalog: countries and cities with stable ids and names in Albanian, Macedonian and English.
 * Matches, venues and availability keep a free-text city that equals the canonical English name; profiles hold ids.
 */
@Service
public class GeoCatalogService {
    public static final int DEFAULT_LIMIT = 50;
    public static final int MAX_LIMIT = 100;

    private final JdbcTemplate jdbcTemplate;

    public GeoCatalogService(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    /** Launch countries first, then the rest by name in the requested language. */
    @Transactional(readOnly = true)
    public List<CountryResponse> countries(String locale) {
        String name = nameColumn(locale);
        return jdbcTemplate.query(
                "SELECT code, " + name + " AS name, launch FROM countries ORDER BY launch DESC, " + name + ", code",
                (rs, row) -> new CountryResponse(rs.getString("code"), rs.getString("name"), rs.getBoolean("launch")));
    }

    @Transactional(readOnly = true)
    public boolean countryExists(String code) {
        Integer count = jdbcTemplate.queryForObject("SELECT COUNT(*) FROM countries WHERE code = ?", Integer.class, code);
        return count != null && count > 0;
    }

    /** Cities of one country; {@code query} matches any of the three names or an alias, case-insensitively. */
    @Transactional(readOnly = true)
    public List<CityResponse> cities(String countryCode, String query, String locale, int limit) {
        String name = nameColumn(locale);
        String needle = query == null ? "" : query.trim().toLowerCase(Locale.ROOT);
        int size = Math.max(1, Math.min(limit, MAX_LIMIT));
        String pattern = "%" + escapeLike(needle) + "%";
        return jdbcTemplate.query("""
                SELECT id, country_code, %s AS name, name_en
                FROM cities
                WHERE country_code = ?
                  AND (? = '' OR LOWER(name_en) LIKE ? ESCAPE '\\' OR LOWER(name_sq) LIKE ? ESCAPE '\\'
                       OR LOWER(name_mk) LIKE ? ESCAPE '\\' OR LOWER(aliases) LIKE ? ESCAPE '\\')
                ORDER BY %s, id
                LIMIT ?
                """.formatted(name, name),
                (rs, row) -> new CityResponse(rs.getString("id"), rs.getString("country_code"), rs.getString("name"), rs.getString("name_en")),
                countryCode, needle, pattern, pattern, pattern, pattern, size);
    }

    @Transactional(readOnly = true)
    public Optional<CityResponse> city(String id, String locale) {
        String name = nameColumn(locale);
        return jdbcTemplate.query(
                "SELECT id, country_code, " + name + " AS name, name_en FROM cities WHERE id = ?",
                (rs, row) -> new CityResponse(rs.getString("id"), rs.getString("country_code"), rs.getString("name"), rs.getString("name_en")),
                id).stream().findFirst();
    }

    /** Recognises free text (any language or spelling, or an alias) as a catalog city. Empty when it matches nothing. */
    @Transactional(readOnly = true)
    public Optional<CityResponse> resolve(String text) {
        if (text == null || text.isBlank()) {
            return Optional.empty();
        }
        String key = text.trim().toLowerCase(Locale.ROOT);
        return jdbcTemplate.query("""
                SELECT id, country_code, name_en AS name, name_en FROM cities
                WHERE LOWER(name_en) = ? OR LOWER(name_sq) = ? OR LOWER(name_mk) = ?
                   OR POSITION(? IN '|' || aliases || '|') > 0
                ORDER BY id
                LIMIT 1
                """,
                (rs, row) -> new CityResponse(rs.getString("id"), rs.getString("country_code"), rs.getString("name"), rs.getString("name_en")),
                key, key, key, "|" + key + "|").stream().findFirst();
    }

    private static String nameColumn(String locale) {
        return switch (locale == null ? "en" : locale) {
            case "sq" -> "name_sq";
            case "mk" -> "name_mk";
            default -> "name_en";
        };
    }

    private static String escapeLike(String value) {
        return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
    }
}
