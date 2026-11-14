package app.ekipa.api.profile;

import java.util.UUID;

public record SocialUserResponse(UUID id, String username, String displayName) {
}
