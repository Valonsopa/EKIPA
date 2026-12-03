package app.ekipa.api.esports;

import java.util.List;
import java.util.regex.Pattern;

/** OpenID 2.0 constants for Steam's official sign-in. */
final class SteamOpenId {
    static final String STEAM_ENDPOINT = "https://steamcommunity.com/openid/login";
    static final String NS = "http://specs.openid.net/auth/2.0";
    static final String IDENTIFIER_SELECT = "http://specs.openid.net/auth/2.0/identifier_select";
    /** Steam claimed IDs look like https://steamcommunity.com/openid/id/76561197960287930. */
    static final Pattern CLAIMED_ID = Pattern.compile("^https://steamcommunity\\.com/openid/id/(7656119\\d{10})$");
    /** Fields that must be covered by Steam's signature, otherwise an attacker could change them freely. */
    static final List<String> REQUIRED_SIGNED_FIELDS = List.of(
            "op_endpoint", "claimed_id", "identity", "return_to", "response_nonce", "assoc_handle");
    static final String RETURN_PATH = "/v1/steam/openid/return";

    private SteamOpenId() {
    }
}
