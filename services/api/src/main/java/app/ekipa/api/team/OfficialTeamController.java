package app.ekipa.api.team;

import app.ekipa.api.profile.UserRateLimitService;
import app.ekipa.api.security.AuthPrincipal;
import jakarta.validation.Valid;
import java.time.Duration;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/v1/teams")
public class OfficialTeamController {
    private final OfficialTeamService teamService;
    private final UserRateLimitService rateLimitService;

    public OfficialTeamController(OfficialTeamService teamService, UserRateLimitService rateLimitService) {
        this.teamService = teamService;
        this.rateLimitService = rateLimitService;
    }

    @GetMapping
    public List<OfficialTeamResponse> list(
            @AuthenticationPrincipal AuthPrincipal principal,
            @RequestParam(value = "activity", required = false) String activitySlug,
            @RequestParam(value = "q", required = false) String query,
            @RequestParam(value = "locale", defaultValue = "sq") String locale) {
        rateLimitService.consume(principal.userId(), "team-search", 30, Duration.ofMinutes(1));
        return teamService.list(principal.userId(), activitySlug, query, locale);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public OfficialTeamResponse create(
            @AuthenticationPrincipal AuthPrincipal principal,
            @Valid @RequestBody OfficialTeamCreateRequest request) {
        rateLimitService.consume(principal.userId(), "team-create", 3, Duration.ofHours(1));
        return teamService.create(principal.userId(), request);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void archive(
            @AuthenticationPrincipal AuthPrincipal principal,
            @PathVariable UUID id) {
        rateLimitService.consume(principal.userId(), "team-archive", 10, Duration.ofHours(1));
        teamService.archive(principal.userId(), id);
    }
}
