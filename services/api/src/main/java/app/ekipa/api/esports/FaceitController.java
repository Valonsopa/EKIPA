package app.ekipa.api.esports;

import app.ekipa.api.security.AuthPrincipal;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class FaceitController {
    private final FaceitStatsService faceitStatsService;

    public FaceitController(FaceitStatsService faceitStatsService) {
        this.faceitStatsService = faceitStatsService;
    }

    @GetMapping("/v1/me/faceit")
    public FaceitStatsResponse myStats(@AuthenticationPrincipal AuthPrincipal principal) {
        return faceitStatsService.forUser(principal.userId());
    }
}
