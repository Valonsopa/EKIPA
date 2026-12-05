package app.ekipa.api.ratelimit;

/**
 * The limits on sign-in and one-time codes. Each rule counts requests per key (a client address, an email or a
 * phone number) in fixed time windows; the numbers come from {@code app.rate-limit.*} (see application.yml).
 */
public enum RateLimitRule {
    /** POST /v1/auth/login, per client address. */
    LOGIN_PER_IP,
    /** POST /v1/auth/login, per email address, so a spread-out attack on one account is limited too. */
    LOGIN_PER_ACCOUNT,
    /** POST /v1/auth/phone/start, per client address (SMS cost and abuse). */
    OTP_START_PER_IP,
    /** POST /v1/auth/phone/start, per phone number, on top of the one-minute resend cooldown. */
    OTP_START_PER_PHONE,
    /** POST /v1/auth/phone/verify, per client address. */
    OTP_VERIFY_PER_IP,
    /** POST /v1/auth/phone/verify, per phone number: caps guesses even when new codes keep being requested. */
    OTP_VERIFY_PER_PHONE,
    /** Register, verify email, forgot password and reset password, per client address. */
    ACCOUNT_RECOVERY_PER_IP,
    /**
     * POST /v1/auth/reset-password, per email address: a new reset code gets five fresh guesses, so without this a
     * spread-out attacker could keep guessing the six-digit code of one account.
     */
    RESET_PER_ACCOUNT
}
