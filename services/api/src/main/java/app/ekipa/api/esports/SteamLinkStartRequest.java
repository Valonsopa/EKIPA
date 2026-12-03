package app.ekipa.api.esports;

import jakarta.validation.constraints.Size;

/**
 * Starts a Steam link. {@code appRedirectUri} is where the browser returns to the app after Steam
 * (for example {@code ekipa://steam-link}); it must start with an allowed prefix. Empty means the default.
 */
public record SteamLinkStartRequest(@Size(max = 300) String appRedirectUri) {
}
