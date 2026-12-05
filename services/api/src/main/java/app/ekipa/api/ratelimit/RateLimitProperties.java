package app.ekipa.api.ratelimit;

import java.time.Duration;
import java.util.EnumMap;
import java.util.Map;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * {@code app.rate-limit.<rule>.max} requests per {@code app.rate-limit.<rule>.window}, for every
 * {@link RateLimitRule}. Every rule must be configured: a missing or zero limit stops the server at start-up
 * instead of silently switching the limit off.
 */
@ConfigurationProperties("app.rate-limit")
public record RateLimitProperties(
        Limit loginPerIp,
        Limit loginPerAccount,
        Limit otpStartPerIp,
        Limit otpStartPerPhone,
        Limit otpVerifyPerIp,
        Limit otpVerifyPerPhone,
        Limit accountRecoveryPerIp,
        Limit resetPerAccount) {
    /** The longest window a rule may use; rows older than this are deleted. */
    public static final Duration MAX_WINDOW = Duration.ofDays(1);

    public record Limit(int max, Duration window) {
        void validate(RateLimitRule rule) {
            if (max < 1) {
                throw new IllegalStateException("app.rate-limit for " + rule + " needs max of at least 1");
            }
            if (window == null || window.toSeconds() < 1 || window.compareTo(MAX_WINDOW) > 0) {
                throw new IllegalStateException(
                        "app.rate-limit for " + rule + " needs a window between 1 second and " + MAX_WINDOW);
            }
        }
    }

    public Map<RateLimitRule, Limit> byRule() {
        Map<RateLimitRule, Limit> limits = new EnumMap<>(RateLimitRule.class);
        limits.put(RateLimitRule.LOGIN_PER_IP, loginPerIp);
        limits.put(RateLimitRule.LOGIN_PER_ACCOUNT, loginPerAccount);
        limits.put(RateLimitRule.OTP_START_PER_IP, otpStartPerIp);
        limits.put(RateLimitRule.OTP_START_PER_PHONE, otpStartPerPhone);
        limits.put(RateLimitRule.OTP_VERIFY_PER_IP, otpVerifyPerIp);
        limits.put(RateLimitRule.OTP_VERIFY_PER_PHONE, otpVerifyPerPhone);
        limits.put(RateLimitRule.ACCOUNT_RECOVERY_PER_IP, accountRecoveryPerIp);
        limits.put(RateLimitRule.RESET_PER_ACCOUNT, resetPerAccount);
        for (RateLimitRule rule : RateLimitRule.values()) {
            Limit limit = limits.get(rule);
            if (limit == null) {
                throw new IllegalStateException("app.rate-limit for " + rule + " is not configured");
            }
            limit.validate(rule);
        }
        return limits;
    }
}
