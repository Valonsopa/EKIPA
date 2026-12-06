package app.ekipa.api.profile;

import app.ekipa.api.error.ApiException;
import app.ekipa.api.error.FieldErrorCode;
import java.sql.Timestamp;
import java.time.Clock;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Extended player profile (T12): languages, interests, frequency, style, schedule, per-activity preferences and per-field privacy. */
@Service
public class ProfileDetailsService {
    static final Set<String> FREQUENCY = Set.of("RARELY", "WEEKLY_1_2", "WEEKLY_3_4", "DAILY");
    static final Set<String> STYLE = Set.of("CASUAL", "COMPETITIVE", "BOTH");
    static final Set<String> DAYS = Set.of("MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN");
    static final Set<String> TIMES = Set.of("MORNING", "AFTERNOON", "EVENING", "LATE");
    static final Set<String> SKILL = Set.of("BEGINNER", "INTERMEDIATE", "ADVANCED");
    static final Set<String> VISIBILITY = Set.of("PUBLIC", "FRIENDS", "PRIVATE");
    /** Field key to column. */
    static final Map<String, String> PRIVACY_COLUMNS = Map.of(
            "languages", "privacy_languages", "interests", "privacy_interests", "frequency", "privacy_frequency",
            "playStyle", "privacy_play_style", "schedule", "privacy_schedule", "preferences", "privacy_preferences");

    private final JdbcTemplate jdbc;
    private final Clock clock;

    public ProfileDetailsService(JdbcTemplate jdbc, Clock clock) {
        this.jdbc = jdbc;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public ProfileDetailsResponse get(UUID userId) {
        List<ProfileDetailsResponse> rows = jdbc.query("SELECT * FROM player_profile_details WHERE user_id = ?", (rs, i) -> {
            Map<String, String> privacy = new LinkedHashMap<>();
            for (Map.Entry<String, String> e : PRIVACY_COLUMNS.entrySet()) {
                privacy.put(e.getKey(), rs.getString(e.getValue()));
            }
            return new ProfileDetailsResponse(split(rs.getString("languages")), splitKeepCase(rs.getString("interests")),
                    rs.getString("training_frequency"), rs.getString("play_frequency"), rs.getString("play_style"),
                    split(rs.getString("preferred_days")), split(rs.getString("preferred_times")), privacy, preferences(userId));
        }, userId);
        if (!rows.isEmpty()) {
            return rows.get(0);
        }
        Map<String, String> defaults = new LinkedHashMap<>();
        defaults.put("languages", "PUBLIC");
        defaults.put("interests", "PUBLIC");
        defaults.put("frequency", "FRIENDS");
        defaults.put("playStyle", "PUBLIC");
        defaults.put("schedule", "FRIENDS");
        defaults.put("preferences", "PUBLIC");
        return new ProfileDetailsResponse(List.of(), List.of(), null, null, null, List.of(), List.of(), defaults, preferences(userId));
    }

    @Transactional
    public ProfileDetailsResponse update(UUID userId, ProfileDetailsRequest r) {
        Timestamp now = Timestamp.from(clock.instant());
        jdbc.update("""
                INSERT INTO player_profile_details (user_id, updated_at)
                SELECT ?, ? WHERE NOT EXISTS (SELECT 1 FROM player_profile_details WHERE user_id = ?)
                """, userId, now, userId);
        if (r.languages() != null) {
            set(userId, "languages", join(lower(r.languages(), "languages"), 80, "languages"), now);
        }
        if (r.interests() != null) {
            set(userId, "interests", join(r.interests().stream().map(String::trim).filter(s -> !s.isEmpty()).toList(), 400, "interests"), now);
        }
        if (r.trainingFrequency() != null) {
            set(userId, "training_frequency", oneOf(r.trainingFrequency(), FREQUENCY, "trainingFrequency"), now);
        }
        if (r.playFrequency() != null) {
            set(userId, "play_frequency", oneOf(r.playFrequency(), FREQUENCY, "playFrequency"), now);
        }
        if (r.playStyle() != null) {
            set(userId, "play_style", oneOf(r.playStyle(), STYLE, "playStyle"), now);
        }
        if (r.preferredDays() != null) {
            set(userId, "preferred_days", join(allOf(r.preferredDays(), DAYS, "preferredDays"), 40, "preferredDays"), now);
        }
        if (r.preferredTimes() != null) {
            set(userId, "preferred_times", join(allOf(r.preferredTimes(), TIMES, "preferredTimes"), 60, "preferredTimes"), now);
        }
        if (r.fieldPrivacy() != null) {
            for (Map.Entry<String, String> e : r.fieldPrivacy().entrySet()) {
                String column = PRIVACY_COLUMNS.get(e.getKey());
                if (column == null || !VISIBILITY.contains(e.getValue())) {
                    throw ApiException.invalidField("fieldPrivacy", FieldErrorCode.INVALID);
                }
                set(userId, column, e.getValue(), now);
            }
        }
        if (r.activityPreferences() != null) {
            replacePreferences(userId, r.activityPreferences());
        }
        return get(userId);
    }

    /** Deterministic completion: the weights add up to 100 and depend only on stored values. */
    @Transactional(readOnly = true)
    public ProfileCompletionResponse completion(UUID userId) {
        Map<String, Object> p = jdbc.queryForMap(
                "SELECT display_name, country_code, city, bio FROM player_profiles WHERE user_id = ?", userId);
        Integer activities = jdbc.queryForObject("SELECT COUNT(*) FROM player_activities WHERE user_id = ?", Integer.class, userId);
        ProfileDetailsResponse d = get(userId);
        List<ProfileCompletionResponse.Item> items = new ArrayList<>();
        items.add(new ProfileCompletionResponse.Item("displayName", 10, filled(p.get("display_name"))));
        items.add(new ProfileCompletionResponse.Item("country", 15, filled(p.get("country_code"))));
        items.add(new ProfileCompletionResponse.Item("city", 15, filled(p.get("city"))));
        items.add(new ProfileCompletionResponse.Item("bio", 10, filled(p.get("bio"))));
        items.add(new ProfileCompletionResponse.Item("activities", 15, activities != null && activities > 0));
        items.add(new ProfileCompletionResponse.Item("languages", 10, !d.languages().isEmpty()));
        items.add(new ProfileCompletionResponse.Item("playStyle", 10, d.playStyle() != null || d.playFrequency() != null));
        items.add(new ProfileCompletionResponse.Item("schedule", 10, !d.preferredDays().isEmpty() || !d.preferredTimes().isEmpty()));
        items.add(new ProfileCompletionResponse.Item("preferences", 5, !d.activityPreferences().isEmpty()));
        int percent = items.stream().filter(ProfileCompletionResponse.Item::done).mapToInt(ProfileCompletionResponse.Item::weight).sum();
        return new ProfileCompletionResponse(percent, items);
    }

    private void replacePreferences(UUID userId, List<ProfileDetailsRequest.ActivityPreference> prefs) {
        Set<String> seen = new LinkedHashSet<>();
        for (ProfileDetailsRequest.ActivityPreference p : prefs) {
            Integer known = jdbc.queryForObject("SELECT COUNT(*) FROM activities WHERE slug = ? AND active = TRUE", Integer.class, p.activitySlug());
            if (known == null || known != 1 || !seen.add(p.activitySlug())) {
                throw ApiException.invalidField("activityPreferences", FieldErrorCode.INVALID);
            }
            if (p.skillLevel() != null) {
                oneOf(p.skillLevel(), SKILL, "activityPreferences");
            }
        }
        jdbc.update("DELETE FROM player_activity_preferences WHERE user_id = ?", userId);
        for (ProfileDetailsRequest.ActivityPreference p : prefs) {
            List<String> positions = p.positions() == null ? List.of() : p.positions().stream().map(String::trim).filter(s -> !s.isEmpty()).toList();
            jdbc.update("""
                    INSERT INTO player_activity_preferences (user_id, activity_slug, skill_level, experience_years, positions)
                    VALUES (?, ?, ?, ?, ?)
                    """, userId, p.activitySlug(), p.skillLevel(), p.experienceYears(), join(positions, 200, "activityPreferences"));
        }
    }

    private List<ProfileDetailsRequest.ActivityPreference> preferences(UUID userId) {
        return jdbc.query("""
                SELECT activity_slug, skill_level, experience_years, positions
                FROM player_activity_preferences WHERE user_id = ? ORDER BY activity_slug
                """, (rs, i) -> new ProfileDetailsRequest.ActivityPreference(rs.getString("activity_slug"),
                rs.getString("skill_level"), (Integer) rs.getObject("experience_years"), splitKeepCase(rs.getString("positions"))), userId);
    }

    private void set(UUID userId, String column, Object value, Timestamp now) {
        // Column names come from fixed internal constants only, never from the request.
        jdbc.update("UPDATE player_profile_details SET " + column + " = ?, updated_at = ? WHERE user_id = ?", value, now, userId);
    }

    private static String oneOf(String value, Set<String> allowed, String field) {
        if (value.isBlank()) {
            return null;
        }
        if (!allowed.contains(value)) {
            throw ApiException.invalidField(field, FieldErrorCode.INVALID);
        }
        return value;
    }

    private static List<String> allOf(List<String> values, Set<String> allowed, String field) {
        List<String> out = new ArrayList<>(new LinkedHashSet<>(values));
        for (String v : out) {
            if (!allowed.contains(v)) {
                throw ApiException.invalidField(field, FieldErrorCode.INVALID);
            }
        }
        return out;
    }

    private static List<String> lower(List<String> values, String field) {
        List<String> out = new ArrayList<>();
        for (String v : new LinkedHashSet<>(values)) {
            String code = v.trim().toLowerCase(java.util.Locale.ROOT);
            if (!code.matches("[a-z]{2,3}(-[a-z]{2,4})?")) {
                throw ApiException.invalidField(field, FieldErrorCode.INVALID);
            }
            out.add(code);
        }
        return out;
    }

    private static String join(List<String> values, int max, String field) {
        for (String v : values) {
            if (v.contains(",")) {
                throw ApiException.invalidField(field, FieldErrorCode.INVALID);
            }
        }
        String joined = String.join(",", values);
        if (joined.length() > max) {
            throw ApiException.invalidField(field, FieldErrorCode.TOO_LONG);
        }
        return joined;
    }

    private static List<String> split(String value) {
        return splitKeepCase(value);
    }

    private static List<String> splitKeepCase(String value) {
        if (value == null || value.isBlank()) {
            return List.of();
        }
        return Arrays.stream(value.split(",")).filter(s -> !s.isEmpty()).toList();
    }

    private static boolean filled(Object value) {
        return value != null && !value.toString().isBlank();
    }
}
