package app.ekipa.api.squad;

import app.ekipa.api.profile.UserRateLimitService;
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
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/v1/casual-squads")
public class CasualSquadController {
    private final CasualSquadService casualSquadService;
    private final UserRateLimitService rateLimitService;

    public CasualSquadController(CasualSquadService casualSquadService, UserRateLimitService rateLimitService) {
        this.casualSquadService = casualSquadService;
        this.rateLimitService = rateLimitService;
    }

    @GetMapping
    public List<CasualSquadResponse> list(
            @AuthenticationPrincipal AuthPrincipal principal,
            @RequestParam(value = "activity", required = false) String activitySlug,
            @RequestParam(value = "q", required = false) String query,
            @RequestParam(value = "locale", defaultValue = "sq") String locale) {
        rateLimitService.consume(principal.userId(), "casual-squad-search", 30, Duration.ofMinutes(1));
        return casualSquadService.list(principal.userId(), activitySlug, query, locale);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public CasualSquadResponse create(
            @AuthenticationPrincipal AuthPrincipal principal,
            @Valid @RequestBody CasualSquadCreateRequest request) {
        rateLimitService.consume(principal.userId(), "casual-squad-create", 5, Duration.ofHours(1));
        return casualSquadService.create(principal.userId(), request);
    }

    @PostMapping("/{id}/join")
    public CasualSquadResponse join(
            @AuthenticationPrincipal AuthPrincipal principal,
            @PathVariable UUID id) {
        rateLimitService.consume(principal.userId(), "casual-squad-membership", 30, Duration.ofMinutes(1));
        return casualSquadService.join(principal.userId(), id);
    }

    @PostMapping("/{id}/leave")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void leave(
            @AuthenticationPrincipal AuthPrincipal principal,
            @PathVariable UUID id) {
        rateLimitService.consume(principal.userId(), "casual-squad-membership", 30, Duration.ofMinutes(1));
        casualSquadService.leave(principal.userId(), id);
    }

    @PostMapping("/{id}/cancel")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void cancel(
            @AuthenticationPrincipal AuthPrincipal principal,
            @PathVariable UUID id) {
        rateLimitService.consume(principal.userId(), "casual-squad-cancel", 10, Duration.ofHours(1));
        casualSquadService.cancel(principal.userId(), id);
    }
}
