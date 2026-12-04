package app.ekipa.api.error;

import java.util.List;
import org.springframework.http.HttpStatus;

/**
 * An error with a stable, machine-readable code. Clients map the code to translated text;
 * the server never sends translated text. The optional message is for the server log only and is never sent to
 * the client.
 */
public class ApiException extends RuntimeException {
    private final HttpStatus status;
    private final ErrorCode code;
    private final List<FieldError> fieldErrors;

    public ApiException(HttpStatus status, ErrorCode code) {
        this(status, code, code.name());
    }

    public ApiException(HttpStatus status, ErrorCode code, String logMessage) {
        this(status, code, logMessage, List.of());
    }

    private ApiException(HttpStatus status, ErrorCode code, String logMessage, List<FieldError> fieldErrors) {
        super(logMessage);
        this.status = status;
        this.code = code;
        this.fieldErrors = List.copyOf(fieldErrors);
    }

    /** 400 VALIDATION_FAILED for one field, for checks that bean validation cannot express. */
    public static ApiException invalidField(String field, FieldErrorCode fieldCode) {
        return new ApiException(HttpStatus.BAD_REQUEST, ErrorCode.VALIDATION_FAILED,
                "Invalid field " + field + ": " + fieldCode, List.of(new FieldError(field, fieldCode)));
    }

    public HttpStatus status() {
        return status;
    }

    public ErrorCode code() {
        return code;
    }

    public List<FieldError> fieldErrors() {
        return fieldErrors;
    }
}
