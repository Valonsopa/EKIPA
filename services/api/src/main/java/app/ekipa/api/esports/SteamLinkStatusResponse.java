package app.ekipa.api.esports;

import java.time.Instant;

/**
 * Whether Steam linking is switched on here, and the caller's linked Steam account, if any.
 * Only the SteamID64 confirmed by Steam is stored; no Steam password is ever requested.
 */
public record SteamLinkStatusResponse(
        boolean available,
        boolean linked,
        String steamId,
        String profileUrl,
        Instant linkedAt) {
}
