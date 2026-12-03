package app.ekipa.api.identity;

import app.ekipa.api.security.AuthPrincipal;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Placeholder endpoints for identity verification (AC-23). While the switch is off they answer
 * 503 IDENTITY_VERIFICATION_UNAVAILABLE and store nothing.
 */
@RestController
public class IdentityVerificationController {
    private final IdentityVerificationService identityVerificationService;

    public IdentityVerificationController(IdentityVerificationService identityVerificationService) {
        this.identityVerificationService = identityVerificationService;
    }

    @GetMapping("/v1/me/identity-verification")
    public void status(@AuthenticationPrincipal AuthPrincipal principal) {
        identityVerificationService.requireAvailable();
        // Unreachable until an approved provider is integrated.
        throw new IllegalStateException("Identity verification provider is not implemented");
    }

    @PostMapping("/v1/me/identity-verification")
    public void start(@AuthenticationPrincipal AuthPrincipal principal) {
        identityVerificationService.requireAvailable();
        throw new IllegalStateException("Identity verification provider is not implemented");
    }
}
