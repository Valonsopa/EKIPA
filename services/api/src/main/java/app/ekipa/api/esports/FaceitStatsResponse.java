package app.ekipa.api.esports;

import java.time.Instant;

/**
 * FACEIT stats for the caller (AC-22). {@code stats} is present only for AVAILABLE and STALE;
 * for UNAVAILABLE it is null and {@code reason} says why. STALE means FACEIT could not be reached and these
 * are the last values it sent, fetched at {@code fetchedAt}.
 */
public record FaceitStatsResponse(Status status, Reason reason, FaceitStats stats, Instant fetchedAt) {
    public enum Status { AVAILABLE, STALE, UNAVAILABLE }

    public enum Reason {
        /** No FACEIT API key is configured on the server. */
        NOT_CONFIGURED,
        /** The user has not linked a Steam account, so there is nothing to look up. */
        STEAM_NOT_LINKED,
        /** FACEIT has no CS2 data for this Steam account. */
        NO_DATA,
        /** FACEIT failed, timed out or sent an unreadable answer. */
        PROVIDER_ERROR
    }

    static FaceitStatsResponse unavailable(Reason reason) {
        return new FaceitStatsResponse(Status.UNAVAILABLE, reason, null, null);
    }
}
