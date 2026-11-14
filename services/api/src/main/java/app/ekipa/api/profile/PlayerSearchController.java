package app.ekipa.api.profile;

import app.ekipa.api.security.AuthPrincipal;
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

    public PlayerSearchController(PlayerSearchService playerSearchService) {
        this.playerSearchService = playerSearchService;
    }

    @GetMapping("/search")
    public List<PlayerSearchResponse> search(
            @AuthenticationPrincipal AuthPrincipal principal,
            @RequestParam("q") String query,
            @RequestParam(value = "activity", required = false) String activitySlug) {
        return playerSearchService.search(principal.userId(), query, activitySlug);
    }
}
