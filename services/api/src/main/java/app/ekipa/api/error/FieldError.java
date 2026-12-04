package app.ekipa.api.error;

/** One rejected request field: the field name as the client sent it and a {@link FieldErrorCode}. */
public record FieldError(String field, FieldErrorCode code) {
}
