package app.ekipa.api.esports;

import java.time.Instant;

/** The Steam sign-in page to open in the browser, and when this link attempt stops working. */
public record SteamLinkStartResponse(String authUrl, Instant expiresAt) {
}
