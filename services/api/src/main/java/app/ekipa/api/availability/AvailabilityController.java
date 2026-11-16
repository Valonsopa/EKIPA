package app.ekipa.api.availability;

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
@RequestMapping("/v1/availability")
public class AvailabilityController {
    private final AvailabilityService availabilityService;
    private final AvailabilityMatchingService matchingService;
    private final AvailabilityInvitationService invitationService;
    private final UserRateLimitService rateLimitService;

    public AvailabilityController(
            AvailabilityService availabilityService,
            AvailabilityMatchingService matchingService,
            AvailabilityInvitationService invitationService,
            UserRateLimitService rateLimitService) {
        this.availabilityService = availabilityService;
        this.matchingService = matchingService;
        this.invitationService = invitationService;
        this.rateLimitService = rateLimitService;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public AvailabilityResponse create(
            @AuthenticationPrincipal AuthPrincipal principal,
            @Valid @RequestBody AvailabilityCreateRequest request) {
        return availabilityService.create(principal.userId(), request);
    }

    @GetMapping
    public List<AvailabilityResponse> list(
            @AuthenticationPrincipal AuthPrincipal principal,
            @RequestParam(value = "activity", required = false) String activitySlug) {
        return availabilityService.list(principal.userId(), activitySlug);
    }

    @GetMapping("/matches")
    public List<AvailabilityMatchResponse> findMatches(
            @AuthenticationPrincipal AuthPrincipal principal,
            @RequestParam(value = "activity", required = false) String activitySlug) {
        rateLimitService.consume(
                principal.userId(), "availability-matches", 30, Duration.ofMinutes(1));
        return matchingService.findMatches(principal.userId(), activitySlug);
    }

    @PatchMapping("/{id}")
    public AvailabilityResponse update(
            @AuthenticationPrincipal AuthPrincipal principal,
            @PathVariable UUID id,
            @Valid @RequestBody AvailabilityUpdateRequest request) {
        return availabilityService.update(principal.userId(), id, request);
    }

    @PostMapping("/{id}/invite")
    public AvailabilityInvitationResponse invite(
            @AuthenticationPrincipal AuthPrincipal principal,
            @PathVariable UUID id,
            @Valid @RequestBody AvailabilityInviteRequest request) {
        rateLimitService.consume(
                principal.userId(), "availability-invite", 10, Duration.ofHours(1));
        return invitationService.invite(principal.userId(), id, request.userId());
    }

    @GetMapping("/invitations")
    public List<AvailabilityInvitationResponse> listInvitations(
            @AuthenticationPrincipal AuthPrincipal principal) {
        return invitationService.list(principal.userId());
    }

    @PostMapping("/invitations/{invitationId}/accept")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void acceptInvitation(
            @AuthenticationPrincipal AuthPrincipal principal,
            @PathVariable UUID invitationId) {
        invitationService.respond(principal.userId(), invitationId, true);
    }

    @PostMapping("/invitations/{invitationId}/decline")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void declineInvitation(
            @AuthenticationPrincipal AuthPrincipal principal,
            @PathVariable UUID invitationId) {
        invitationService.respond(principal.userId(), invitationId, false);
    }

    @PostMapping("/invitations/{invitationId}/cancel")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void cancelInvitation(
            @AuthenticationPrincipal AuthPrincipal principal,
            @PathVariable UUID invitationId) {
        invitationService.cancel(principal.userId(), invitationId);
    }
}
