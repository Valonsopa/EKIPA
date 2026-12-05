package app.ekipa.api.account;

import app.ekipa.api.profile.UserRateLimitService;
import app.ekipa.api.security.AuthPrincipal;
import java.time.Duration;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Request, inspect and cancel the deletion of one's own account (AC-25). */
@RestController
@RequestMapping("/v1/me/account-deletion")
public class AccountDeletionController {
    private final AccountDeletionService accountDeletionService;

    private final UserRateLimitService rateLimitService;

    public AccountDeletionController(
            AccountDeletionService accountDeletionService, UserRateLimitService rateLimitService) {
        this.accountDeletionService = accountDeletionService;
        this.rateLimitService = rateLimitService;
    }

    @GetMapping
    public AccountDeletionResponse status(@AuthenticationPrincipal AuthPrincipal principal) {
        return accountDeletionService.status(principal.userId());
    }

    @PostMapping
    @ResponseStatus(HttpStatus.ACCEPTED)
    public AccountDeletionResponse request(
            @AuthenticationPrincipal AuthPrincipal principal,
            @Valid @RequestBody AccountDeletionRequest request) {
        // The password check must not become a way to guess the password with a stolen access token.
        rateLimitService.consume(principal.userId(), "account-deletion", 5, Duration.ofMinutes(15));
        return accountDeletionService.request(principal.userId(), request.password());
    }

    @DeleteMapping
    public AccountDeletionResponse cancel(@AuthenticationPrincipal AuthPrincipal principal) {
        return accountDeletionService.cancel(principal.userId());
    }
}
