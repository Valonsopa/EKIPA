package app.ekipa.api.profile;

import java.util.List;
import java.util.Map;

public record ProfileDetailsResponse(
        List<String> languages,
        List<String> interests,
        String trainingFrequency,
        String playFrequency,
        String playStyle,
        List<String> preferredDays,
        List<String> preferredTimes,
        Map<String, String> fieldPrivacy,
        List<ProfileDetailsRequest.ActivityPreference> activityPreferences) {
}
