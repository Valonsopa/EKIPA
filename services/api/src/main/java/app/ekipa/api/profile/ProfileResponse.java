package app.ekipa.api.profile;

import java.util.List;
import java.util.UUID;

public record ProfileResponse(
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
        boolean emailVerified,
        List<String> activitySlugs,
        List<ActivityRankResponse> activityRanks) {
}
