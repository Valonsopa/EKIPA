package app.ekipa.api.profile;

import app.ekipa.api.auth.AuthService;
import app.ekipa.api.auth.UserSessionResponse;
import app.ekipa.api.security.AuthPrincipal;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/v1/me")
public class ProfileController {
    private final PlayerProfileService profileService;
    private final AuthService authService;
    private final ProfileDetailsService detailsService;

    public ProfileController(PlayerProfileService profileService, AuthService authService, ProfileDetailsService detailsService) {
        this.profileService = profileService;
        this.detailsService = detailsService;
        this.authService = authService;
    }

    @GetMapping({"", "/profile"})
    public ProfileResponse getProfile(@AuthenticationPrincipal AuthPrincipal principal) {
        return profileService.get(principal.userId());
    }

    @PatchMapping("/profile")
    public ProfileResponse updateProfile(
            @AuthenticationPrincipal AuthPrincipal principal,
            @Valid @RequestBody ProfileUpdateRequest request) {
        return profileService.update(principal.userId(), request);
    }

    @GetMapping("/profile/details")
    public ProfileDetailsResponse getDetails(@AuthenticationPrincipal AuthPrincipal principal) {
        return detailsService.get(principal.userId());
    }

    @PatchMapping("/profile/details")
    public ProfileDetailsResponse updateDetails(
            @AuthenticationPrincipal AuthPrincipal principal,
            @Valid @RequestBody ProfileDetailsRequest request) {
        return detailsService.update(principal.userId(), request);
    }

    @GetMapping("/profile/completion")
    public ProfileCompletionResponse completion(@AuthenticationPrincipal AuthPrincipal principal) {
        return detailsService.completion(principal.userId());
    }

    @PutMapping("/activities")
    public ProfileResponse replaceActivities(
            @AuthenticationPrincipal AuthPrincipal principal,
            @Valid @RequestBody ActivitySelectionRequest request) {
        return profileService.replaceActivities(principal.userId(), request);
    }

    @GetMapping("/sessions")
    public List<UserSessionResponse> listSessions(@AuthenticationPrincipal AuthPrincipal principal) {
        return authService.listSessions(principal.userId(), principal.sessionId());
    }

    @DeleteMapping("/sessions/{sessionId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void revokeSession(
            @AuthenticationPrincipal AuthPrincipal principal,
            @PathVariable UUID sessionId) {
        authService.revokeSession(principal.userId(), sessionId);
    }
}
