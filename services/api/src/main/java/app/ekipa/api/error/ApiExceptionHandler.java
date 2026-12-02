package app.ekipa.api.error;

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
        return ResponseEntity.status(exception.status()).body(problem);
    }
}
