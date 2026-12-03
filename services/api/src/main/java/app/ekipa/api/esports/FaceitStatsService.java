package app.ekipa.api.esports;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

/**
 * FACEIT stats with an explicit state (AC-22). Answers are cached briefly per Steam account. When FACEIT
 * fails, the last real answer is shown as STALE (with its time) if it is recent enough; otherwise the state
 * is UNAVAILABLE. Values are never made up.
 */
@Service
public class FaceitStatsService {
    private static final Logger log = LoggerFactory.getLogger(FaceitStatsService.class);
    private static final int MAX_CACHE_ENTRIES = 10_000;

    private final FaceitClient client;
    private final SteamLinkService steamLinks;
    private final Clock clock;
    private final Duration cacheTtl;
    private final Duration staleMaxAge;
    private final Map<String, Cached> cache = new ConcurrentHashMap<>();

    public FaceitStatsService(
            FaceitClient client,
            SteamLinkService steamLinks,
            Clock clock,
            @Value("${app.faceit.cache-ttl:PT5M}") Duration cacheTtl,
            @Value("${app.faceit.stale-max-age:PT24H}") Duration staleMaxAge) {
        this.client = client;
        this.steamLinks = steamLinks;
        this.clock = clock;
        this.cacheTtl = cacheTtl;
        this.staleMaxAge = staleMaxAge;
    }

    public FaceitStatsResponse forUser(UUID userId) {
        if (!client.isAvailable()) {
            return FaceitStatsResponse.unavailable(FaceitStatsResponse.Reason.NOT_CONFIGURED);
        }
        Optional<String> steamId = steamLinks.linkedSteamId(userId);
        if (steamId.isEmpty()) {
            return FaceitStatsResponse.unavailable(FaceitStatsResponse.Reason.STEAM_NOT_LINKED);
        }
        return forSteamId(steamId.get());
    }

    FaceitStatsResponse forSteamId(String steamId) {
        Instant now = clock.instant();
        Cached cached = cache.get(steamId);
        if (cached != null && cached.fetchedAt().plus(cacheTtl).isAfter(now)) {
            return cached.response();
        }
        try {
            Optional<FaceitStats> stats = client.findCs2Stats(steamId);
            FaceitStatsResponse response = stats
                    .map(found -> new FaceitStatsResponse(FaceitStatsResponse.Status.AVAILABLE, null, found, now))
                    .orElseGet(() -> FaceitStatsResponse.unavailable(FaceitStatsResponse.Reason.NO_DATA));
            if (cache.size() >= MAX_CACHE_ENTRIES) {
                cache.clear();
            }
            cache.put(steamId, new Cached(response, now));
            return response;
        } catch (FaceitUnavailableException exception) {
            log.warn("FACEIT lookup failed: {}", exception.getMessage());
            if (cached != null && cached.response().status() == FaceitStatsResponse.Status.AVAILABLE
                    && cached.fetchedAt().plus(staleMaxAge).isAfter(now)) {
                return new FaceitStatsResponse(FaceitStatsResponse.Status.STALE, FaceitStatsResponse.Reason.PROVIDER_ERROR,
                        cached.response().stats(), cached.fetchedAt());
            }
            return FaceitStatsResponse.unavailable(FaceitStatsResponse.Reason.PROVIDER_ERROR);
        }
    }

    private record Cached(FaceitStatsResponse response, Instant fetchedAt) {
    }
}
