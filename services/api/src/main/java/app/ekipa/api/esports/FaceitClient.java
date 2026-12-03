package app.ekipa.api.esports;

import java.util.Optional;

/** Reads FACEIT CS2 stats for a Steam account (AC-22). Selected by {@link FaceitConfiguration}. */
public interface FaceitClient {
    /** False when FACEIT is switched off (no API key), so callers can say "not configured". */
    boolean isAvailable();

    /**
     * The FACEIT CS2 stats of the player who owns this SteamID64, or empty when FACEIT has no such player
     * or no CS2 data for them.
     *
     * @throws FaceitUnavailableException when FACEIT cannot be asked or its answer cannot be read
     */
    Optional<FaceitStats> findCs2Stats(String steamId64) throws FaceitUnavailableException;
}
