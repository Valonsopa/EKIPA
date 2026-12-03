package app.ekipa.api.rating;

import app.ekipa.api.profile.UserRateLimitService;
import app.ekipa.api.security.AdminAuthorizationService;
import app.ekipa.api.security.AuthPrincipal;
import jakarta.validation.Valid;
import java.time.Duration;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Seasons and leaderboards (AC-14, AC-16). Starting and ending seasons needs the super-admin role. */
@RestController
public class RatingController {
    private final SeasonService seasonService;
    private final LeaderboardService leaderboardService;
    private final AdminAuthorizationService adminAuthorizationService;
    private final UserRateLimitService rateLimitService;

    public RatingController(
            SeasonService seasonService,
            LeaderboardService leaderboardService,
            AdminAuthorizationService adminAuthorizationService,
            UserRateLimitService rateLimitService) {
        this.seasonService = seasonService;
        this.leaderboardService = leaderboardService;
        this.adminAuthorizationService = adminAuthorizationService;
        this.rateLimitService = rateLimitService;
    }

    @GetMapping("/v1/seasons")
    public List<SeasonResponse> seasons(@RequestParam String activitySlug) {
        return seasonService.list(activitySlug);
    }

    @GetMapping("/v1/ratings/leaderboard")
    public LeaderboardResponse leaderboard(
            @AuthenticationPrincipal AuthPrincipal principal,
            @RequestParam String activitySlug,
            @RequestParam(defaultValue = "TEAM") SubjectType subjectType) {
        rateLimitService.consume(principal.userId(), "rating-leaderboard", 60, Duration.ofMinutes(1));
        return leaderboardService.leaderboard(principal.userId(), activitySlug, subjectType);
    }

    @PostMapping("/v1/admin/seasons")
    @ResponseStatus(HttpStatus.CREATED)
    public SeasonResponse startSeason(
            @AuthenticationPrincipal AuthPrincipal principal,
            @Valid @RequestBody SeasonStartRequest request) {
        adminAuthorizationService.requireSuperAdmin(principal.userId());
        int carryOver = request.carryOverPercent() == null
                ? EloRating.DEFAULT_CARRY_OVER_PERCENT
                : request.carryOverPercent();
        return seasonService.start(request.activitySlug(), request.name(), carryOver);
    }

    @PostMapping("/v1/admin/seasons/{id}/end")
    public SeasonResponse endSeason(@AuthenticationPrincipal AuthPrincipal principal, @PathVariable UUID id) {
        adminAuthorizationService.requireSuperAdmin(principal.userId());
        return seasonService.end(id);
    }
}
