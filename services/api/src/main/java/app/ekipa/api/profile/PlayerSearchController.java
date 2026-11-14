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

    public PlayerSearchController(
            PlayerSearchService playerSearchService,
            UserRateLimitService rateLimitService) {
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
}
