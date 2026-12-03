package app.ekipa.api.admin;

import app.ekipa.api.admin.AdminModels.Dashboard;
import app.ekipa.api.admin.AdminModels.MatchDetail;
import app.ekipa.api.admin.AdminModels.MatchStatusFilter;
import app.ekipa.api.admin.AdminModels.MatchSummary;
import app.ekipa.api.admin.AdminModels.PostDetail;
import app.ekipa.api.admin.AdminModels.PostStatus;
import app.ekipa.api.admin.AdminModels.PostSummary;
import app.ekipa.api.admin.AdminModels.ReasonRequest;
import app.ekipa.api.admin.AdminModels.StaffRole;
import app.ekipa.api.admin.AdminModels.SuspendRequest;
import app.ekipa.api.admin.AdminModels.TournamentDetail;
import app.ekipa.api.admin.AdminModels.TournamentSummary;
import app.ekipa.api.admin.AdminModels.UserDetail;
import app.ekipa.api.admin.AdminModels.UserStatus;
import app.ekipa.api.admin.AdminModels.UserSummary;
import app.ekipa.api.security.AuthPrincipal;
import app.ekipa.api.tournament.TournamentStatus;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * The admin panel API (T07): dashboard, users, content (posts), casual matches and tournaments. Every method is for
 * moderators and super admins only (checked in the services, 403 for everyone else) and every write is audited.
 */
@RestController
@RequestMapping("/v1/admin")
public class AdminController {
    private final AdminDashboardService dashboardService;
    private final AdminUserService userService;
    private final AdminContentService contentService;
    private final AdminMatchService matchService;
    private final AdminTournamentService tournamentService;

    public AdminController(
            AdminDashboardService dashboardService,
            AdminUserService userService,
            AdminContentService contentService,
            AdminMatchService matchService,
            AdminTournamentService tournamentService) {
        this.dashboardService = dashboardService;
        this.userService = userService;
        this.contentService = contentService;
        this.matchService = matchService;
        this.tournamentService = tournamentService;
    }

    @GetMapping("/dashboard")
    public Dashboard dashboard(@AuthenticationPrincipal AuthPrincipal principal) {
        return dashboardService.dashboard(principal.userId());
    }

    // ---- Users ----

    @GetMapping("/users")
    public List<UserSummary> users(
            @AuthenticationPrincipal AuthPrincipal principal,
            @RequestParam(value = "q", required = false) String query,
            @RequestParam(value = "status", required = false) UserStatus status,
            @RequestParam(value = "role", required = false) StaffRole role,
            @RequestParam(value = "limit", required = false) Integer limit,
            @RequestParam(value = "offset", required = false) Integer offset) {
        return userService.list(principal.userId(), query, status, role, limit, offset);
    }

    @GetMapping("/users/{id}")
    public UserDetail user(@AuthenticationPrincipal AuthPrincipal principal, @PathVariable UUID id) {
        return userService.get(principal.userId(), id);
    }

    @PostMapping("/users/{id}/suspend")
    public UserDetail suspend(
            @AuthenticationPrincipal AuthPrincipal principal,
            @PathVariable UUID id,
            @Valid @RequestBody SuspendRequest request) {
        return userService.suspend(principal.userId(), id, request);
    }

    @PostMapping("/users/{id}/restore")
    public UserDetail restore(
            @AuthenticationPrincipal AuthPrincipal principal,
            @PathVariable UUID id,
            @Valid @RequestBody ReasonRequest request) {
        return userService.restore(principal.userId(), id, request.reason());
    }

    // ---- Content ("Looking to Play" posts) ----

    @GetMapping("/content/posts")
    public List<PostSummary> posts(
            @AuthenticationPrincipal AuthPrincipal principal,
            @RequestParam(value = "q", required = false) String query,
            @RequestParam(value = "status", required = false) PostStatus status,
            @RequestParam(value = "activity", required = false) String activitySlug,
            @RequestParam(value = "limit", required = false) Integer limit,
            @RequestParam(value = "offset", required = false) Integer offset) {
        return contentService.list(principal.userId(), query, status, activitySlug, limit, offset);
    }

    @GetMapping("/content/posts/{id}")
    public PostDetail post(@AuthenticationPrincipal AuthPrincipal principal, @PathVariable UUID id) {
        return contentService.get(principal.userId(), id);
    }

    @PostMapping("/content/posts/{id}/remove")
    public PostDetail removePost(
            @AuthenticationPrincipal AuthPrincipal principal,
            @PathVariable UUID id,
            @Valid @RequestBody ReasonRequest request) {
        return contentService.remove(principal.userId(), id, request.reason());
    }

    // ---- Casual matches ----

    @GetMapping("/matches")
    public List<MatchSummary> matches(
            @AuthenticationPrincipal AuthPrincipal principal,
            @RequestParam(value = "q", required = false) String query,
            @RequestParam(value = "status", required = false) MatchStatusFilter status,
            @RequestParam(value = "activity", required = false) String activitySlug,
            @RequestParam(value = "limit", required = false) Integer limit,
            @RequestParam(value = "offset", required = false) Integer offset) {
        return matchService.list(principal.userId(), query, status, activitySlug, limit, offset);
    }

    @GetMapping("/matches/{id}")
    public MatchDetail match(@AuthenticationPrincipal AuthPrincipal principal, @PathVariable UUID id) {
        return matchService.get(principal.userId(), id);
    }

    @PostMapping("/matches/{id}/cancel")
    public MatchDetail cancelMatch(
            @AuthenticationPrincipal AuthPrincipal principal,
            @PathVariable UUID id,
            @Valid @RequestBody ReasonRequest request) {
        return matchService.cancel(principal.userId(), id, request.reason());
    }

    // ---- Tournaments ----

    @GetMapping("/tournaments")
    public List<TournamentSummary> tournaments(
            @AuthenticationPrincipal AuthPrincipal principal,
            @RequestParam(value = "q", required = false) String query,
            @RequestParam(value = "status", required = false) TournamentStatus status,
            @RequestParam(value = "activity", required = false) String activitySlug,
            @RequestParam(value = "limit", required = false) Integer limit,
            @RequestParam(value = "offset", required = false) Integer offset) {
        return tournamentService.list(principal.userId(), query, status, activitySlug, limit, offset);
    }

    @GetMapping("/tournaments/{id}")
    public TournamentDetail tournament(@AuthenticationPrincipal AuthPrincipal principal, @PathVariable UUID id) {
        return tournamentService.get(principal.userId(), id);
    }

    @PostMapping("/tournaments/{id}/cancel")
    public TournamentDetail cancelTournament(
            @AuthenticationPrincipal AuthPrincipal principal,
            @PathVariable UUID id,
            @Valid @RequestBody ReasonRequest request) {
        return tournamentService.cancel(principal.userId(), id, request.reason());
    }
}
