package app.ekipa.api.profile;

import java.util.List;
import java.util.UUID;

/**
 * What another player may see. Never contains email, phone, date of birth or locale. {@code details} holds only the
 * fields the owner allows for this viewer; {@code relationship} is SELF, NONE, FRIENDS, REQUEST_SENT or REQUEST_RECEIVED.
 */
public record PublicProfileResponse(
        UUID id,
        String username,
        String displayName,
        String city,
        String countryCode,
        String bio,
        String relationship,
        List<String> activitySlugs,
        List<ActivityRankResponse> activityRanks,
        ProfileDetailsResponse details) {
}
