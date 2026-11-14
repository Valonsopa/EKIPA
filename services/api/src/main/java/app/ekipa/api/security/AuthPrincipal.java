package app.ekipa.api.security;

import java.util.UUID;

public record AuthPrincipal(UUID userId, UUID sessionId) {
}
