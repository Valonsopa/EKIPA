package app.ekipa.api.profile;

import app.ekipa.api.security.AuthPrincipal;
import java.time.Duration;
import java.util.List;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/v1/players")
public class PlayerSearchController {
    private final PlayerSearchService playerSearchService;
    private final UserRateLimitService rateLimitService;
    private final PublicProfileService publicProfileService;

    public PlayerSearchController(
            PlayerSearchService playerSearchService,
            UserRateLimitService rateLimitService,
            PublicProfileService publicProfileService) {
        this.publicProfileService = publicProfileService;
        this.playerSearchService = playerSearchService;
        this.rateLimitService = rateLimitService;
    }

    @GetMapping("/search")
    public List<PlayerSearchResponse> search(
            @AuthenticationPrincipal AuthPrincipal principal,
            @RequestParam("q") String query,
            @RequestParam(value = "activity", required = false) String activitySlug) {
        rateLimitService.consume(principal.userId(), "player-search", 30, Duration.ofMinutes(1));
        return playerSearchService.search(principal.userId(), query, activitySlug);
    }

    @GetMapping("/{playerId}")
    public PublicProfileResponse profile(
            @AuthenticationPrincipal AuthPrincipal principal,
            @org.springframework.web.bind.annotation.PathVariable java.util.UUID playerId) {
        rateLimitService.consume(principal.userId(), "player-profile", 60, Duration.ofMinutes(1));
        return publicProfileService.get(principal.userId(), playerId);
    }
}
