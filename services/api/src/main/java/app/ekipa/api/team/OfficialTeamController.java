package app.ekipa.api.team;

import app.ekipa.api.profile.UserRateLimitService;
import app.ekipa.api.security.AuthPrincipal;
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
import jakarta.validation.Valid;

@RestController
@RequestMapping("/v1/teams")
public class OfficialTeamController {
    private final OfficialTeamService teamService;
    private final OfficialTeamInvitationService invitationService;
    private final UserRateLimitService rateLimitService;

    public OfficialTeamController(
            OfficialTeamService teamService,
            OfficialTeamInvitationService invitationService,
            UserRateLimitService rateLimitService) {
        this.teamService = teamService;
        this.invitationService = invitationService;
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

    /** Whether the caller may create an official team, so the app can explain what is missing before the form. */
    @GetMapping("/creator-eligibility")
    public TeamCreatorEligibilityResponse creatorEligibility(
            @AuthenticationPrincipal AuthPrincipal principal,
            @RequestParam(value = "activity", required = false) String activitySlug) {
        rateLimitService.consume(principal.userId(), "team-creator-eligibility", 30, Duration.ofMinutes(1));
        return teamService.creatorEligibility(principal.userId(), activitySlug);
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

    @PostMapping("/{id}/members/{memberId}/role")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void changeRole(
            @AuthenticationPrincipal AuthPrincipal principal,
            @PathVariable UUID id,
            @PathVariable UUID memberId,
            @Valid @RequestBody OfficialTeamRoleRequest request) {
        rateLimitService.consume(principal.userId(), "team-role-change", 30, Duration.ofHours(1));
        teamService.changeRole(principal.userId(), id, memberId, request.role().trim().toUpperCase());
    }

    @DeleteMapping("/{id}/members/{memberId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void removeMember(
            @AuthenticationPrincipal AuthPrincipal principal,
            @PathVariable UUID id,
            @PathVariable UUID memberId) {
        rateLimitService.consume(principal.userId(), "team-member-remove", 30, Duration.ofHours(1));
        teamService.removeMember(principal.userId(), id, memberId);
    }

    @PostMapping("/{id}/leave")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void leave(
            @AuthenticationPrincipal AuthPrincipal principal,
            @PathVariable UUID id) {
        rateLimitService.consume(principal.userId(), "team-leave", 30, Duration.ofMinutes(1));
        teamService.leave(principal.userId(), id);
    }

    @GetMapping("/{id}/members")
    public List<OfficialTeamMemberResponse> members(
            @AuthenticationPrincipal AuthPrincipal principal,
            @PathVariable UUID id) {
        rateLimitService.consume(principal.userId(), "team-roster", 30, Duration.ofMinutes(1));
        return teamService.members(principal.userId(), id);
    }

    @GetMapping("/invitations")
    public List<OfficialTeamInvitationResponse> invitations(
            @AuthenticationPrincipal AuthPrincipal principal) {
        rateLimitService.consume(principal.userId(), "team-invitations", 30, Duration.ofMinutes(1));
        return invitationService.list(principal.userId());
    }

    @PostMapping("/{id}/invitations")
    @ResponseStatus(HttpStatus.CREATED)
    public OfficialTeamInvitationResponse invite(
            @AuthenticationPrincipal AuthPrincipal principal,
            @PathVariable UUID id,
            @Valid @RequestBody OfficialTeamInviteRequest request) {
        rateLimitService.consume(principal.userId(), "team-invite", 20, Duration.ofHours(1));
        return invitationService.invite(principal.userId(), id, request.userId());
    }

    @PostMapping("/invitations/{invitationId}/{response}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void respond(
            @AuthenticationPrincipal AuthPrincipal principal,
            @PathVariable UUID invitationId,
            @PathVariable String response) {
        rateLimitService.consume(principal.userId(), "team-invitation-response", 30, Duration.ofMinutes(1));
        invitationService.respond(principal.userId(), invitationId, response);
    }

    @PostMapping("/invitations/{invitationId}/cancel")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void cancelInvitation(
            @AuthenticationPrincipal AuthPrincipal principal,
            @PathVariable UUID invitationId) {
        rateLimitService.consume(principal.userId(), "team-invitation-cancel", 20, Duration.ofHours(1));
        invitationService.cancel(principal.userId(), invitationId);
    }
}
