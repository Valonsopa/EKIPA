package app.ekipa.api.error;

/** Why one request field was rejected, in the {@code fieldErrors} of a VALIDATION_FAILED problem. */
public enum FieldErrorCode {
    /** The field is missing, null or blank. */
    REQUIRED,
    /** Shorter, smaller or earlier than allowed. */
    TOO_SHORT,
    /** Longer, larger or later than allowed. */
    TOO_LONG,
    /** Does not have the expected format (pattern, email, UUID, date, number, enum value). */
    INVALID_FORMAT,
    /** Any other rule. */
    INVALID
}
