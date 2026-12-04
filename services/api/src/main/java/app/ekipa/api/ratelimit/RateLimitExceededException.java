package app.ekipa.api.ratelimit;

import app.ekipa.api.error.ApiException;
import app.ekipa.api.error.ErrorCode;
import java.time.Duration;
import org.springframework.http.HttpStatus;

/** 429 TOO_MANY_ATTEMPTS; the response carries a {@code Retry-After} header (seconds). */
public class RateLimitExceededException extends ApiException {
    private final Duration retryAfter;

    public RateLimitExceededException(Duration retryAfter) {
        super(HttpStatus.TOO_MANY_REQUESTS, ErrorCode.TOO_MANY_ATTEMPTS);
        this.retryAfter = retryAfter;
    }

    public Duration retryAfter() {
        return retryAfter;
    }
}
