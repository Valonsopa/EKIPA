package app.ekipa.api.profile;

import app.ekipa.api.catalog.CityResponse;
import app.ekipa.api.catalog.GeoCatalogService;
import app.ekipa.api.error.ApiException;
import app.ekipa.api.error.ErrorCode;
import app.ekipa.api.error.FieldErrorCode;
import java.sql.Timestamp;
import java.time.Clock;
import java.util.HashSet;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class PlayerProfileService {
    private final JdbcTemplate jdbcTemplate;
    private final Clock clock;
    private final GeoCatalogService catalog;

    public PlayerProfileService(JdbcTemplate jdbcTemplate, Clock clock, GeoCatalogService catalog) {
        this.jdbcTemplate = jdbcTemplate;
        this.clock = clock;
        this.catalog = catalog;
    }

    @Transactional(readOnly = true)
    public ProfileResponse get(UUID userId) {
        List<ProfileRecord> profiles = jdbcTemplate.query("""
                SELECT p.user_id, p.username, p.display_name, p.city, p.country_code, p.city_id, p.show_flag, p.bio,
                       p.locale, p.visibility, u.email_verified
                FROM player_profiles p JOIN users u ON u.id = p.user_id
                WHERE p.user_id = ?
                """,
                (resultSet, rowNumber) -> new ProfileRecord(
                        resultSet.getObject("user_id", UUID.class),
                        resultSet.getString("username"),
                        resultSet.getString("display_name"),
                        resultSet.getString("city"),
                        resultSet.getString("country_code"),
                        resultSet.getString("city_id"),
                        resultSet.getBoolean("show_flag"),
                        resultSet.getString("bio"),
                        resultSet.getString("locale"),
                        resultSet.getString("visibility"),
                        resultSet.getBoolean("email_verified")),
                userId);
        ProfileRecord profile = profiles.stream().findFirst()
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, ErrorCode.NOT_FOUND, "Profile not found"));
        return new ProfileResponse(
                profile.id(),
                profile.username(),
                profile.displayName(),
                profile.city(),
                profile.countryCode(),
                profile.cityId(),
                profile.showFlag(),
                profile.bio(),
                profile.locale(),
                profile.visibility(),
                profile.emailVerified(),
                getActivitySlugs(userId),
                getActivityRanks(userId));
    }

    @Transactional
    public ProfileResponse update(UUID userId, ProfileUpdateRequest request) {
        if (request.displayName() != null) {
            jdbcTemplate.update("""
                    UPDATE player_profiles SET display_name = ?, updated_at = ?
                    WHERE user_id = ?
                    """, request.displayName().trim(), Timestamp.from(clock.instant()), userId);
        }
        updateLocation(userId, request);
        if (request.bio() != null) {
            jdbcTemplate.update("""
                    UPDATE player_profiles SET bio = ?, updated_at = ?
                    WHERE user_id = ?
                    """, nullableTrim(request.bio()), Timestamp.from(clock.instant()), userId);
        }
        if (request.locale() != null) {
            jdbcTemplate.update("""
                    UPDATE player_profiles SET locale = ?, updated_at = ?
                    WHERE user_id = ?
                    """, request.locale(), Timestamp.from(clock.instant()), userId);
        }
        if (request.visibility() != null) {
            jdbcTemplate.update("""
                    UPDATE player_profiles SET visibility = ?, updated_at = ?
                    WHERE user_id = ?
                    """, request.visibility(), Timestamp.from(clock.instant()), userId);
        }
        return get(userId);
    }

    /**
     * City and country. A catalog {@code cityId} wins and fixes the country and the canonical English city text;
     * free-text {@code city} is kept as typed and gets the catalog ids when it is recognised, otherwise it is a custom locality;
     * {@code countryCode} alone moves the residence country and drops a city that belongs to another country.
     */
    private void updateLocation(UUID userId, ProfileUpdateRequest request) {
        Timestamp now = Timestamp.from(clock.instant());
        if (request.cityId() != null) {
            if (request.cityId().isBlank()) {
                jdbcTemplate.update("UPDATE player_profiles SET city_id = NULL, updated_at = ? WHERE user_id = ?", now, userId);
            } else {
                CityResponse city = catalog.city(request.cityId().trim(), "en")
                        .orElseThrow(() -> ApiException.invalidField("cityId", FieldErrorCode.INVALID));
                if (request.countryCode() != null && !request.countryCode().isBlank()
                        && !request.countryCode().equalsIgnoreCase(city.countryCode())) {
                    throw ApiException.invalidField("cityId", FieldErrorCode.INVALID);
                }
                setCity(userId, city, now);
            }
        } else if (request.city() != null) {
            String text = nullableTrim(request.city());
            var match = catalog.resolve(text);
            if (match.isPresent()) {
                // Recognised: add the ids, keep the text exactly as the player typed it.
                jdbcTemplate.update("""
                        UPDATE player_profiles SET city = ?, city_id = ?, country_code = ?, updated_at = ?
                        WHERE user_id = ?
                        """, text, match.get().id(), match.get().countryCode(), now, userId);
            } else {
                jdbcTemplate.update("UPDATE player_profiles SET city = ?, city_id = NULL, updated_at = ? WHERE user_id = ?", text, now, userId);
            }
        }
        if (request.countryCode() != null && request.cityId() == null) {
            if (request.countryCode().isBlank()) {
                jdbcTemplate.update("UPDATE player_profiles SET country_code = NULL, updated_at = ? WHERE user_id = ?", now, userId);
            } else {
                String code = request.countryCode().toUpperCase(java.util.Locale.ROOT);
                if (!catalog.countryExists(code)) {
                    throw ApiException.invalidField("countryCode", FieldErrorCode.INVALID);
                }
                jdbcTemplate.update("""
                        UPDATE player_profiles SET country_code = ?, updated_at = ?,
                               city_id = CASE WHEN city_id IN (SELECT id FROM cities WHERE country_code = ?) THEN city_id ELSE NULL END
                        WHERE user_id = ?
                        """, code, now, code, userId);
            }
        }
        if (request.showFlag() != null) {
            jdbcTemplate.update("UPDATE player_profiles SET show_flag = ?, updated_at = ? WHERE user_id = ?", request.showFlag(), now, userId);
        }
    }

    private void setCity(UUID userId, CityResponse city, Timestamp now) {
        jdbcTemplate.update("""
                UPDATE player_profiles SET city_id = ?, country_code = ?, city = ?, updated_at = ?
                WHERE user_id = ?
                """, city.id(), city.countryCode(), city.nameEn(), now, userId);
    }

    @Transactional
    public ProfileResponse replaceActivities(UUID userId, ActivitySelectionRequest request) {
        List<String> slugs = request.activitySlugs() == null ? List.of() : request.activitySlugs();
        if (new HashSet<>(slugs).size() != slugs.size()) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, ErrorCode.UNPROCESSABLE, "Duplicate activity");
        }
        for (String slug : slugs) {
            Integer count = jdbcTemplate.queryForObject(
                    "SELECT COUNT(*) FROM activities WHERE slug = ? AND active = TRUE",
                    Integer.class,
                    slug);
            if (count == null || count != 1) {
                throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, ErrorCode.UNPROCESSABLE, "Unknown activity");
            }
        }
        jdbcTemplate.update("DELETE FROM player_activities WHERE user_id = ?", userId);
        for (String slug : slugs) {
            jdbcTemplate.update(
                    "INSERT INTO player_activities (user_id, activity_slug) VALUES (?, ?)",
                    userId,
                    slug);
        }
        return get(userId);
    }

    private List<String> getActivitySlugs(UUID userId) {
        return jdbcTemplate.queryForList(
                "SELECT activity_slug FROM player_activities WHERE user_id = ? ORDER BY activity_slug",
                String.class,
                userId);
    }

    private List<ActivityRankResponse> getActivityRanks(UUID userId) {
        return jdbcTemplate.query("""
                SELECT activity_slug, rank_code
                FROM player_activity_ranks
                WHERE user_id = ?
                ORDER BY activity_slug
                """,
                (resultSet, rowNumber) -> new ActivityRankResponse(
                        resultSet.getString("activity_slug"),
                        resultSet.getString("rank_code")),
                userId);
    }

    private static String nullableTrim(String value) {
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    private record ProfileRecord(
            UUID id,
            String username,
            String displayName,
            String city,
            String countryCode,
            String cityId,
            boolean showFlag,
            String bio,
            String locale,
            String visibility,
            boolean emailVerified) {
    }
}
