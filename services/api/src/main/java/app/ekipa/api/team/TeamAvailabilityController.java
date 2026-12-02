package app.ekipa.api.team;

import app.ekipa.api.profile.UserRateLimitService;
import app.ekipa.api.security.AuthPrincipal;
import jakarta.validation.Valid;
import java.time.Duration;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/v1/teams")
public class TeamAvailabilityController {
    private final TeamAvailabilityService availabilityService;
    private final UserRateLimitService rateLimitService;

    public TeamAvailabilityController(
            TeamAvailabilityService availabilityService, UserRateLimitService rateLimitService) {
        this.availabilityService = availabilityService;
        this.rateLimitService = rateLimitService;
    }

    @GetMapping("/availability")
    public List<TeamAvailabilityResponse> list(
            @AuthenticationPrincipal AuthPrincipal principal,
            @RequestParam(value = "activity", required = false) String activitySlug,
            @RequestParam(value = "city", required = false) String city,
            @RequestParam(value = "mode", required = false) TeamAvailabilityMode mode,
            @RequestParam(value = "team", required = false) UUID teamId,
            @RequestParam(value = "locale", defaultValue = "sq") String locale) {
        rateLimitService.consume(principal.userId(), "team-availability-search", 30, Duration.ofMinutes(1));
        return availabilityService.list(principal.userId(), activitySlug, city, mode, teamId, locale);
    }

    @PostMapping("/{id}/availability")
    @ResponseStatus(HttpStatus.CREATED)
    public TeamAvailabilityResponse create(
            @AuthenticationPrincipal AuthPrincipal principal,
            @PathVariable UUID id,
            @Valid @RequestBody TeamAvailabilityCreateRequest request) {
        rateLimitService.consume(principal.userId(), "team-availability-change", 30, Duration.ofHours(1));
        return availabilityService.create(principal.userId(), id, request);
    }

    @PatchMapping("/availability/{availabilityId}")
    public TeamAvailabilityResponse update(
            @AuthenticationPrincipal AuthPrincipal principal,
            @PathVariable UUID availabilityId,
            @Valid @RequestBody TeamAvailabilityUpdateRequest request) {
        rateLimitService.consume(principal.userId(), "team-availability-change", 30, Duration.ofHours(1));
        return availabilityService.update(principal.userId(), availabilityId, request);
    }
}
