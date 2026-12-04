package app.ekipa.api.ratelimit;

import app.ekipa.api.error.ApiException;
import app.ekipa.api.error.ErrorCode;
import java.time.Duration;
import org.springframework.http.HttpStatus;

/**
 * 429 with a {@code Retry-After} header (seconds): TOO_MANY_ATTEMPTS for sign-in and one-time codes, RATE_LIMITED
 * for the per-user action limits.
 */
public class RateLimitExceededException extends ApiException {
    private final Duration retryAfter;

    public RateLimitExceededException(Duration retryAfter) {
        this(retryAfter, ErrorCode.TOO_MANY_ATTEMPTS);
    }

    public RateLimitExceededException(Duration retryAfter, ErrorCode code) {
        super(HttpStatus.TOO_MANY_REQUESTS, code);
        this.retryAfter = retryAfter;
    }

    public Duration retryAfter() {
        return retryAfter;
    }
}
