package app.ekipa.api.profile;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.Map;

/** Fields left out (null) are not changed; a present list replaces the stored one. Codes are checked in the service. */
public record ProfileDetailsRequest(
        @Size(max = 8) List<@Size(min = 2, max = 8) String> languages,
        @Size(max = 10) List<@Size(min = 1, max = 30) String> interests,
        String trainingFrequency,
        String playFrequency,
        String playStyle,
        @Size(max = 7) List<String> preferredDays,
        @Size(max = 4) List<String> preferredTimes,
        /** Field key (languages, interests, frequency, playStyle, schedule, preferences) to PUBLIC, FRIENDS or PRIVATE. */
        Map<String, String> fieldPrivacy,
        @Size(max = 20) List<@jakarta.validation.Valid ActivityPreference> activityPreferences) {

    public record ActivityPreference(
            @Size(min = 1, max = 80) String activitySlug,
            String skillLevel,
            @Min(0) @Max(60) Integer experienceYears,
            @Size(max = 5) List<@Size(min = 1, max = 30) String> positions) {
    }
}
