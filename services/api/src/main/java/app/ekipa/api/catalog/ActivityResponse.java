package app.ekipa.api.catalog;

import java.util.List;

public record ActivityResponse(
        String slug,
        String name,
        String description,
        String iconKey,
        boolean pilot,
        List<ActivityFormatResponse> formats) {
}
