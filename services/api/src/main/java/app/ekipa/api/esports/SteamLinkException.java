package app.ekipa.api.esports;

import app.ekipa.api.error.ErrorCode;

/** A Steam sign-in response that cannot be accepted; the browser is sent back to the app with the code. */
final class SteamLinkException extends RuntimeException {
    private final ErrorCode code;

    SteamLinkException(ErrorCode code, String reason) {
        super(reason);
        this.code = code;
    }

    ErrorCode code() {
        return code;
    }
}
