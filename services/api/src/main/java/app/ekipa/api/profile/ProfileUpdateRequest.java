package app.ekipa.api.profile;

import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/**
 * Fields left out (null) are not changed. {@code cityId} picks a catalog city (an empty string clears it);
 * {@code city} free text is recognised as a catalog city when it matches one and otherwise kept as a custom locality.
 * {@code countryCode} is the country of residence; {@code showFlag} chooses whether a flag is shown beside the name.
 */
public record ProfileUpdateRequest(
        @Pattern(regexp = ".*\\S.*") @Size(max = 80) String displayName,
        @Size(max = 120) String city,
        @Size(max = 280) String bio,
        @Pattern(regexp = "^(sq|mk|en)$") String locale,
        @Pattern(regexp = "^(PUBLIC|FRIENDS|PRIVATE)$") String visibility,
        @Pattern(regexp = "^([A-Za-z]{2})?$") String countryCode,
        @Size(max = 40) String cityId,
        Boolean showFlag) {
}
