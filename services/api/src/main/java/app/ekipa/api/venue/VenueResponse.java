package app.ekipa.api.venue;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

public record VenueResponse(
        UUID id,
        String name,
        String city,
        String address,
        BigDecimal latitude,
        BigDecimal longitude,
        List<String> activitySlugs) {
}
