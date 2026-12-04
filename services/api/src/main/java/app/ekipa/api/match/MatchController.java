package app.ekipa.api.match;

import app.ekipa.api.profile.UserRateLimitService;
import app.ekipa.api.security.AuthPrincipal;
import jakarta.validation.Valid;
import java.time.Duration;
import java.time.Instant;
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
@RequestMapping("/v1/matches")
public class MatchController {
    private final MatchService matchService;
    private final UserRateLimitService rateLimitService;

    public MatchController(MatchService matchService, UserRateLimitService rateLimitService) {
        this.matchService = matchService;
        this.rateLimitService = rateLimitService;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public MatchResponse create(
            @AuthenticationPrincipal AuthPrincipal principal,
            @Valid @RequestBody MatchCreateRequest request) {
        rateLimitService.consume(principal.userId(), "match-create", 10, Duration.ofHours(1));
        return matchService.create(principal.userId(), request);
    }

    @GetMapping
    public List<MatchResponse> list(
            @AuthenticationPrincipal AuthPrincipal principal,
            @RequestParam(value = "activity", required = false) String activitySlug,
            @RequestParam(value = "q", required = false) String query,
            @RequestParam(value = "city", required = false) String city,
            @RequestParam(value = "from", required = false) Instant from,
            @RequestParam(value = "to", required = false) Instant to,
            @RequestParam(value = "openOnly", defaultValue = "false") boolean openOnly) {
        rateLimitService.consume(principal.userId(), "match-search", 30, Duration.ofMinutes(1));
        return matchService.list(principal.userId(), activitySlug, query, city, from, to, openOnly);
    }

    @GetMapping("/{id}")
    public MatchResponse get(@AuthenticationPrincipal AuthPrincipal principal, @PathVariable UUID id) {
        return matchService.get(principal.userId(), id);
    }

    @GetMapping("/{id}/participants")
    public List<MatchParticipantResponse> participants(
            @AuthenticationPrincipal AuthPrincipal principal,
            @PathVariable UUID id) {
        return matchService.participants(principal.userId(), id);
    }

    @PostMapping("/{id}/participants/{participantId}/check-in")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void checkInParticipant(
            @AuthenticationPrincipal AuthPrincipal principal,
            @PathVariable UUID id,
            @PathVariable UUID participantId) {
        matchService.checkInParticipant(principal.userId(), id, participantId);
    }

    @PostMapping("/{id}/result")
    @ResponseStatus(HttpStatus.CREATED)
    public CasualMatchResultResponse submitResult(
            @AuthenticationPrincipal AuthPrincipal principal,
            @PathVariable UUID id,
            @Valid @RequestBody CasualMatchResultRequest request) {
        return matchService.submitCasualResult(principal.userId(), id, request);
    }

    @GetMapping("/{id}/result")
    public CasualMatchResultResponse result(
            @AuthenticationPrincipal AuthPrincipal principal,
            @PathVariable UUID id) {
        return matchService.casualResult(principal.userId(), id);
    }

    @PostMapping("/{id}/join")
    public MatchResponse join(@AuthenticationPrincipal AuthPrincipal principal, @PathVariable UUID id) {
        rateLimitService.consume(principal.userId(), "match-join", 30, Duration.ofMinutes(1));
        return matchService.join(principal.userId(), id);
    }

    @PostMapping("/{id}/waitlist")
    public MatchResponse waitlist(@AuthenticationPrincipal AuthPrincipal principal, @PathVariable UUID id) {
        rateLimitService.consume(principal.userId(), "match-waitlist", 10, Duration.ofHours(1));
        return matchService.waitlist(principal.userId(), id);
    }

    @PostMapping("/{id}/leave")
    public MatchResponse leave(@AuthenticationPrincipal AuthPrincipal principal, @PathVariable UUID id) {
        return matchService.leave(principal.userId(), id);
    }

    @PostMapping("/{id}/accept-offer")
    public MatchResponse acceptOffer(@AuthenticationPrincipal AuthPrincipal principal, @PathVariable UUID id) {
        rateLimitService.consume(principal.userId(), "match-offer-response", 30, Duration.ofMinutes(1));
        return matchService.acceptOffer(principal.userId(), id);
    }

    @PostMapping("/{id}/decline-offer")
    public MatchResponse declineOffer(@AuthenticationPrincipal AuthPrincipal principal, @PathVariable UUID id) {
        rateLimitService.consume(principal.userId(), "match-offer-response", 30, Duration.ofMinutes(1));
        return matchService.declineOffer(principal.userId(), id);
    }

    @PostMapping("/{id}/cancel")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void cancel(@AuthenticationPrincipal AuthPrincipal principal, @PathVariable UUID id) {
        matchService.cancel(principal.userId(), id);
    }

    @PostMapping("/{id}/invitations")
    @ResponseStatus(HttpStatus.CREATED)
    public MatchInvitationResponse invite(
            @AuthenticationPrincipal AuthPrincipal principal,
            @PathVariable UUID id,
            @Valid @RequestBody MatchInviteRequest request) {
        rateLimitService.consume(principal.userId(), "match-invite", 10, Duration.ofHours(1));
        return matchService.invite(principal.userId(), id, request.userId());
    }

    @GetMapping("/invitations")
    public List<MatchInvitationResponse> listInvitations(@AuthenticationPrincipal AuthPrincipal principal) {
        return matchService.listInvitations(principal.userId());
    }

    @PostMapping("/invitations/{invitationId}/accept")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void acceptInvitation(
            @AuthenticationPrincipal AuthPrincipal principal,
            @PathVariable UUID invitationId) {
        rateLimitService.consume(principal.userId(), "match-invitation-response", 30, Duration.ofMinutes(1));
        matchService.respondToInvitation(principal.userId(), invitationId, true);
    }

    @PostMapping("/invitations/{invitationId}/decline")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void declineInvitation(
            @AuthenticationPrincipal AuthPrincipal principal,
            @PathVariable UUID invitationId) {
        rateLimitService.consume(principal.userId(), "match-invitation-response", 30, Duration.ofMinutes(1));
        matchService.respondToInvitation(principal.userId(), invitationId, false);
    }

    @PostMapping("/invitations/{invitationId}/cancel")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void cancelInvitation(
            @AuthenticationPrincipal AuthPrincipal principal,
            @PathVariable UUID invitationId) {
        matchService.cancelInvitation(principal.userId(), invitationId);
    }
}
