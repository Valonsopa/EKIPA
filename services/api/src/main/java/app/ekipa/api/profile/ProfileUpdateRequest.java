package app.ekipa.api.profile;

import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record ProfileUpdateRequest(
        @Pattern(regexp = ".*\\S.*") @Size(max = 80) String displayName,
        @Size(max = 120) String city,
        @Size(max = 280) String bio,
        @Pattern(regexp = "^(sq|mk|en)$") String locale,
        @Pattern(regexp = "^(PUBLIC|FRIENDS|PRIVATE)$") String visibility) {
}
