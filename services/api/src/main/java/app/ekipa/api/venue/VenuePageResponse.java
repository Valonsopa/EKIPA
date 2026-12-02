package app.ekipa.api.venue;

import java.util.List;

public record VenuePageResponse(
        List<VenueResponse> items,
        int page,
        int size,
        long totalItems,
        boolean hasNext) {
}
