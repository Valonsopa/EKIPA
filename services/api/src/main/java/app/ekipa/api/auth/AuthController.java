package app.ekipa.api.auth;

import app.ekipa.api.error.ApiException;
import app.ekipa.api.error.ErrorCode;
import app.ekipa.api.ratelimit.AuthRateLimiter;
import app.ekipa.api.ratelimit.RateLimitRule;
import app.ekipa.api.security.AuthPrincipal;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.bind.annotation.ResponseStatus;

@RestController
@RequestMapping("/v1/auth")
public class AuthController {
    private final AuthService authService;
    private final PhoneOtpService phoneOtpService;
    private final AuthRateLimiter rateLimiter;

    public AuthController(AuthService authService, PhoneOtpService phoneOtpService, AuthRateLimiter rateLimiter) {
        this.authService = authService;
        this.phoneOtpService = phoneOtpService;
        this.rateLimiter = rateLimiter;
    }

    /*
     * Every rate-limit count happens here, before the (transactional) service call: a count is committed in its own
     * transaction, and doing that inside the request's transaction would hold two database connections per request,
     * so a burst of sign-ins could exhaust the pool. AuthRateLimiter refuses to run inside a transaction.
     */

    /**
     * Counts the request against the client address. Behind a reverse proxy the address comes from
     * X-Forwarded-For only when the proxy is trusted (server.forward-headers-strategy, see
     * docs/runbooks/deploy.md); otherwise it is the proxy's own address.
     */
    private void limitClient(RateLimitRule rule, HttpServletRequest http) {
        rateLimiter.consume(rule, http.getRemoteAddr());
    }

    @PostMapping("/phone/start")
    @ResponseStatus(HttpStatus.ACCEPTED)
    public void startPhoneOtp(@Valid @RequestBody PhoneOtpRequest request, HttpServletRequest http) {
        limitClient(RateLimitRule.OTP_START_PER_IP, http);
        rateLimiter.consume(RateLimitRule.OTP_START_PER_PHONE, request.phone());
        phoneOtpService.start(request);
    }

    @PostMapping("/phone/verify")
    public VerificationResponse verifyPhoneOtp(
            @Valid @RequestBody PhoneOtpVerifyRequest request, HttpServletRequest http) {
        limitClient(RateLimitRule.OTP_VERIFY_PER_IP, http);
        rateLimiter.consume(RateLimitRule.OTP_VERIFY_PER_PHONE, request.phone());
        if (!phoneOtpService.verify(request)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, ErrorCode.PHONE_CODE_INVALID);
        }
        return new VerificationResponse(true);
    }

    @PostMapping("/register")
    @ResponseStatus(HttpStatus.CREATED)
    public RegistrationResponse register(@Valid @RequestBody RegistrationRequest request, HttpServletRequest http) {
        limitClient(RateLimitRule.ACCOUNT_RECOVERY_PER_IP, http);
        return authService.register(request);
    }

    @PostMapping("/verify-email")
    public VerificationResponse verifyEmail(@Valid @RequestBody VerifyEmailRequest request, HttpServletRequest http) {
        limitClient(RateLimitRule.ACCOUNT_RECOVERY_PER_IP, http);
        return authService.verifyEmail(request);
    }

    /** Sends a new email verification code (same answer for every address; see AuthService). */
    @PostMapping("/resend-verification")
    @ResponseStatus(HttpStatus.ACCEPTED)
    public ForgotPasswordResponse resendVerification(
            @Valid @RequestBody ResendVerificationRequest request, HttpServletRequest http) {
        limitClient(RateLimitRule.ACCOUNT_RECOVERY_PER_IP, http);
        return authService.resendVerification(request);
    }

    @PostMapping("/forgot-password")
    @ResponseStatus(HttpStatus.ACCEPTED)
    public ForgotPasswordResponse forgotPassword(
            @Valid @RequestBody ForgotPasswordRequest request, HttpServletRequest http) {
        limitClient(RateLimitRule.ACCOUNT_RECOVERY_PER_IP, http);
        return authService.forgotPassword(request);
    }

    @PostMapping("/reset-password")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void resetPassword(@Valid @RequestBody ResetPasswordRequest request, HttpServletRequest http) {
        limitClient(RateLimitRule.ACCOUNT_RECOVERY_PER_IP, http);
        rateLimiter.consume(RateLimitRule.RESET_PER_ACCOUNT, AuthService.normalizeEmail(request.email()));
        if (!authService.resetPassword(request)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, ErrorCode.RESET_CODE_INVALID);
        }
    }

    @PostMapping("/login")
    public TokenResponse login(@Valid @RequestBody LoginRequest request, HttpServletRequest http) {
        limitClient(RateLimitRule.LOGIN_PER_IP, http);
        // Counted before the password check, so guesses on one account are capped however many addresses they
        // come from.
        rateLimiter.consume(RateLimitRule.LOGIN_PER_ACCOUNT, AuthService.normalizeEmail(request.email()));
        return authService.login(request);
    }

    @PostMapping("/refresh")
    public TokenResponse refresh(@Valid @RequestBody RefreshRequest request) {
        return authService.refresh(request.refreshToken());
    }

    @PostMapping("/logout")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void logout(@AuthenticationPrincipal AuthPrincipal principal) {
        authService.logout(principal);
    }
}
