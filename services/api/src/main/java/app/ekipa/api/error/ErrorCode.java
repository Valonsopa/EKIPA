package app.ekipa.api.error;

/** Stable error codes returned in the {@code code} field of problem responses. */
public enum ErrorCode {
    EMAIL_NOT_CONFIGURED,
    SMS_NOT_CONFIGURED,
    SMS_RATE_LIMITED,
    PHONE_CODE_INVALID
}
