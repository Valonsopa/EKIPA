package app.ekipa.api.profile;

import java.util.List;
import java.util.UUID;

public record PlayerSearchResponse(
        UUID id,
        String username,
        String displayName,
        String city,
        String bio,
        String locale,
        List<String> activitySlugs) {
}
