package app.ekipa.api.esports;

import java.util.Optional;

/** Used when APP_FACEIT_API_KEY is not set: FACEIT stats are reported as unavailable, never invented. */
public class UnavailableFaceitClient implements FaceitClient {
    @Override
    public boolean isAvailable() {
        return false;
    }

    @Override
    public Optional<FaceitStats> findCs2Stats(String steamId64) throws FaceitUnavailableException {
        throw new FaceitUnavailableException("FACEIT API key is not configured");
    }
}
