package app.ekipa.api.error;

import app.ekipa.api.ratelimit.RateLimitExceededException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@RestControllerAdvice
public class ApiExceptionHandler {
    @ExceptionHandler(ApiException.class)
    public ResponseEntity<ProblemDetail> handle(ApiException exception) {
        ProblemDetail problem = ProblemDetail.forStatus(exception.status());
        problem.setProperty("code", exception.code().name());
        ResponseEntity.BodyBuilder response = ResponseEntity.status(exception.status());
        if (exception instanceof RateLimitExceededException limited) {
            long seconds = Math.max(1, limited.retryAfter().toSeconds());
            response.header(HttpHeaders.RETRY_AFTER, Long.toString(seconds));
        }
        return response.body(problem);
    }
}
