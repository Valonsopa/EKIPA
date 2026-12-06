package app.ekipa.api.xp;

import app.ekipa.api.profile.UserRateLimitService;
import app.ekipa.api.security.AdminAuthorizationService;
import app.ekipa.api.security.AuthPrincipal;
import app.ekipa.api.error.ApiException;
import app.ekipa.api.error.ErrorCode;
import java.time.Duration;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class XpController {
    private final XpLeaderboardService boards;
    private final XpService xp;
    private final UserRateLimitService rateLimit;
    private final AdminAuthorizationService admin;

    public XpController(XpLeaderboardService boards, XpService xp, UserRateLimitService rateLimit, AdminAuthorizationService admin) {
        this.boards = boards;
        this.xp = xp;
        this.rateLimit = rateLimit;
        this.admin = admin;
    }

    @GetMapping("/v1/xp/leaderboard")
    public XpLeaderboardService.Board leaderboard(
            @AuthenticationPrincipal AuthPrincipal principal,
            @RequestParam(defaultValue = "global") String scope,
            @RequestParam(defaultValue = "all") String window,
            @RequestParam(required = false) String activity) {
        rateLimit.consume(principal.userId(), "xp-leaderboard", 60, Duration.ofMinutes(1));
        return boards.leaderboard(principal.userId(), scope, window, activity);
    }

    @GetMapping("/v1/me/xp")
    public XpLeaderboardService.Mine mine(@AuthenticationPrincipal AuthPrincipal principal) {
        return boards.mine(principal.userId());
    }

    @PostMapping("/v1/admin/xp/{eventId}/reverse")
    public Map<String, Object> reverse(
            @AuthenticationPrincipal AuthPrincipal principal,
            @PathVariable UUID eventId,
            @RequestBody Map<String, String> body) {
        admin.requireSuperAdmin(principal.userId());
        String reason = body.getOrDefault("reason", "").trim();
        if (reason.isEmpty() || reason.length() > 200) {
            throw app.ekipa.api.error.ApiException.invalidField("reason", app.ekipa.api.error.FieldErrorCode.INVALID);
        }
        if (!xp.reverse(eventId, principal.userId(), reason)) {
            throw new ApiException(HttpStatus.NOT_FOUND, ErrorCode.NOT_FOUND, "XP event not found or already reversed");
        }
        return Map.of("reversed", true);
    }
}
