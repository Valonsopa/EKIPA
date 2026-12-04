package app.ekipa.api.error;

import app.ekipa.api.ratelimit.RateLimitExceededException;
import jakarta.validation.ConstraintViolation;
import jakarta.validation.ConstraintViolationException;
import jakarta.validation.Path;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.TypeMismatchException;
import org.springframework.context.MessageSourceResolvable;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.lang.Nullable;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.AuthenticationException;
import org.springframework.validation.BindingResult;
import org.springframework.validation.ObjectError;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.WebRequest;
import org.springframework.web.method.annotation.HandlerMethodValidationException;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;

/**
 * Turns every error into an RFC 9457 problem with a machine-readable {@code code} (launch-polish contract section
 * 1). Bean-validation and unreadable-body errors become 400 VALIDATION_FAILED with {@code fieldErrors}; Spring's own
 * errors (unknown path, wrong method, a {@code ResponseStatusException} from library code) get the generic code of
 * their status. An unexpected exception is not handled here: it reaches RequestIdFilter (which logs it with the
 * request id) and Spring Boot's error page, where {@link CodedErrorAttributes} adds INTERNAL_ERROR. Exception
 * messages and stack traces are never sent to the client.
 */
@RestControllerAdvice
public class ApiExceptionHandler extends ResponseEntityExceptionHandler {
    private static final Logger LOG = LoggerFactory.getLogger(ApiExceptionHandler.class);

    @ExceptionHandler(ApiException.class)
    public ResponseEntity<Object> handle(ApiException exception) {
        ProblemDetail problem = problem(exception.status(), exception.code());
        if (!exception.fieldErrors().isEmpty()) {
            problem.setProperty("fieldErrors", exception.fieldErrors());
        }
        ResponseEntity.BodyBuilder response = ResponseEntity.status(exception.status());
        if (exception instanceof RateLimitExceededException limited) {
            long seconds = Math.max(1, limited.retryAfter().toSeconds());
            response.header(HttpHeaders.RETRY_AFTER, Long.toString(seconds));
        }
        return response.body(problem);
    }

    /** Bean validation on method parameters ({@code @Validated} classes). */
    @ExceptionHandler(ConstraintViolationException.class)
    public ResponseEntity<Object> handle(ConstraintViolationException exception) {
        List<FieldError> errors = new ArrayList<>();
        for (ConstraintViolation<?> violation : exception.getConstraintViolations()) {
            errors.add(new FieldError(leafName(violation.getPropertyPath()), fieldCode(violation)));
        }
        return validationFailed(errors);
    }

    @ExceptionHandler(AccessDeniedException.class)
    public ResponseEntity<Object> handle(AccessDeniedException exception) {
        return ResponseEntity.status(HttpStatus.FORBIDDEN).body(problem(HttpStatus.FORBIDDEN, ErrorCode.FORBIDDEN));
    }

    @ExceptionHandler(AuthenticationException.class)
    public ResponseEntity<Object> handle(AuthenticationException exception) {
        return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                .body(problem(HttpStatus.UNAUTHORIZED, ErrorCode.UNAUTHENTICATED));
    }

    @Override
    protected ResponseEntity<Object> handleMethodArgumentNotValid(
            MethodArgumentNotValidException exception, HttpHeaders headers, HttpStatusCode status,
            WebRequest request) {
        return validationFailed(fieldErrors(exception.getBindingResult()));
    }

    @Override
    protected ResponseEntity<Object> handleHandlerMethodValidationException(
            HandlerMethodValidationException exception, HttpHeaders headers, HttpStatusCode status,
            WebRequest request) {
        List<FieldError> errors = new ArrayList<>();
        exception.getParameterValidationResults().forEach(result -> {
            String name = result.getMethodParameter().getParameterName();
            for (MessageSourceResolvable error : result.getResolvableErrors()) {
                errors.add(new FieldError(name == null ? "request" : name, fieldCode(error)));
            }
        });
        return validationFailed(errors);
    }

    @Override
    protected ResponseEntity<Object> handleHttpMessageNotReadable(
            HttpMessageNotReadableException exception, HttpHeaders headers, HttpStatusCode status,
            WebRequest request) {
        // A body that is not JSON, has a wrong type or an unknown property: name the field when Jackson knows it.
        List<FieldError> errors = new ArrayList<>();
        Throwable cause = exception.getCause();
        if (cause instanceof com.fasterxml.jackson.databind.JsonMappingException mapping && !mapping.getPath().isEmpty()) {
            String field = mapping.getPath().stream()
                    .map(reference -> reference.getFieldName() != null
                            ? reference.getFieldName() : Integer.toString(reference.getIndex()))
                    .reduce((left, right) -> left + "." + right)
                    .orElse("body");
            errors.add(new FieldError(field, FieldErrorCode.INVALID_FORMAT));
        } else {
            errors.add(new FieldError("body", FieldErrorCode.INVALID_FORMAT));
        }
        return validationFailed(errors);
    }

    @Override
    protected ResponseEntity<Object> handleTypeMismatch(
            TypeMismatchException exception, HttpHeaders headers, HttpStatusCode status, WebRequest request) {
        String field = exception instanceof MethodArgumentTypeMismatchException mismatch
                ? mismatch.getName() : exception.getPropertyName();
        return validationFailed(List.of(new FieldError(field == null ? "request" : field,
                FieldErrorCode.INVALID_FORMAT)));
    }

    @Override
    protected ResponseEntity<Object> handleMissingServletRequestParameter(
            MissingServletRequestParameterException exception, HttpHeaders headers, HttpStatusCode status,
            WebRequest request) {
        return validationFailed(List.of(new FieldError(exception.getParameterName(), FieldErrorCode.REQUIRED)));
    }

    /**
     * Every other Spring MVC error (including {@code ResponseStatusException}, which is an
     * {@code ErrorResponseException}): keep the status and headers, replace the body with a problem carrying the
     * generic code of the status and no exception message.
     */
    @Override
    protected ResponseEntity<Object> handleExceptionInternal(
            Exception exception, @Nullable Object body, HttpHeaders headers, HttpStatusCode statusCode,
            WebRequest request) {
        if (statusCode.is5xxServerError()) {
            LOG.error("Server error", exception);
        }
        ProblemDetail problem = ProblemDetail.forStatus(statusCode);
        problem.setProperty("code", ErrorCode.forStatus(statusCode.value()).name());
        return ResponseEntity.status(statusCode).headers(headers).body(problem);
    }

    private static ProblemDetail problem(HttpStatusCode status, ErrorCode code) {
        ProblemDetail problem = ProblemDetail.forStatus(status);
        problem.setProperty("code", code.name());
        return problem;
    }

    private static ResponseEntity<Object> validationFailed(List<FieldError> errors) {
        ProblemDetail problem = problem(HttpStatus.BAD_REQUEST, ErrorCode.VALIDATION_FAILED);
        // One entry per field: the first rule a field broke is enough for the client to explain it.
        Map<String, FieldError> byField = new LinkedHashMap<>();
        errors.forEach(error -> byField.putIfAbsent(error.field(), error));
        problem.setProperty("fieldErrors", List.copyOf(byField.values()));
        return ResponseEntity.badRequest().body(problem);
    }

    private static List<FieldError> fieldErrors(BindingResult result) {
        List<FieldError> errors = new ArrayList<>();
        for (org.springframework.validation.FieldError error : result.getFieldErrors()) {
            errors.add(new FieldError(error.getField(), fieldCode(error)));
        }
        for (ObjectError error : result.getGlobalErrors()) {
            errors.add(new FieldError(error.getObjectName(), FieldErrorCode.INVALID));
        }
        return errors;
    }

    private static FieldErrorCode fieldCode(MessageSourceResolvable error) {
        if (error instanceof ObjectError objectError && objectError.contains(ConstraintViolation.class)) {
            return fieldCode(objectError.unwrap(ConstraintViolation.class));
        }
        String[] codes = error.getCodes();
        if (codes == null || codes.length == 0) {
            return FieldErrorCode.INVALID;
        }
        // The most general code is the bare constraint name, e.g. "NotBlank".
        return fieldCode(codes[codes.length - 1]);
    }

    /** Maps a bean-validation violation to the code the client shows, using the constraint's own bounds. */
    static FieldErrorCode fieldCode(ConstraintViolation<?> violation) {
        String constraint = violation.getConstraintDescriptor().getAnnotation().annotationType().getSimpleName();
        if ("Size".equals(constraint) || "Length".equals(constraint)) {
            Map<String, Object> attributes = violation.getConstraintDescriptor().getAttributes();
            int length = length(violation.getInvalidValue());
            Object min = attributes.get("min");
            if (length >= 0 && min instanceof Integer minimum && length < minimum) {
                return FieldErrorCode.TOO_SHORT;
            }
            return length >= 0 ? FieldErrorCode.TOO_LONG : FieldErrorCode.INVALID;
        }
        return fieldCode(constraint);
    }

    /** Maps a bean-validation constraint name (the annotation's simple name) to a field code. */
    static FieldErrorCode fieldCode(@Nullable String constraint) {
        if (constraint == null) {
            return FieldErrorCode.INVALID;
        }
        return switch (constraint) {
            case "NotNull", "NotBlank", "NotEmpty" -> FieldErrorCode.REQUIRED;
            case "Min", "DecimalMin", "Positive", "PositiveOrZero", "Future", "FutureOrPresent" ->
                    FieldErrorCode.TOO_SHORT;
            case "Max", "DecimalMax", "Negative", "NegativeOrZero", "Past", "PastOrPresent" ->
                    FieldErrorCode.TOO_LONG;
            case "Pattern", "Email", "Digits", "typeMismatch" -> FieldErrorCode.INVALID_FORMAT;
            default -> FieldErrorCode.INVALID;
        };
    }

    private static int length(@Nullable Object value) {
        if (value instanceof CharSequence text) {
            return text.length();
        }
        if (value instanceof java.util.Collection<?> collection) {
            return collection.size();
        }
        if (value instanceof java.util.Map<?, ?> map) {
            return map.size();
        }
        if (value instanceof Object[] array) {
            return array.length;
        }
        return -1;
    }

    private static String leafName(Path path) {
        String name = null;
        for (Path.Node node : path) {
            name = node.getName();
        }
        return name == null ? "request" : name;
    }
}
