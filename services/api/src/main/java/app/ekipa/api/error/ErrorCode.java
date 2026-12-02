package app.ekipa.api.error;

/** Stable error codes returned in the {@code code} field of problem responses. */
public enum ErrorCode {
    EMAIL_NOT_CONFIGURED,
    SMS_NOT_CONFIGURED,
    SMS_RATE_LIMITED,
    PHONE_CODE_INVALID,
    /** A team already has a confirmed match during this time. */
    TEAM_MATCH_TIME_CONFLICT,
    /** The player is on the locked roster of an upcoming or running team match. */
    TEAM_ROSTER_LOCKED,
    /** The user already belongs to an official team in this activity (AC-02). */
    TEAM_MEMBERSHIP_EXISTS,
    /** The referee is a member of one of the two teams. */
    REFEREE_CONFLICT,
    /** Only the referee assigned to this match may do this. */
    REFEREE_NOT_ASSIGNED,
    /** QR check-in is switched off because no signing secret is configured. */
    CHECK_IN_UNAVAILABLE,
    /** Check-in is only possible from shortly before the start until the end of a confirmed match. */
    CHECK_IN_WINDOW_CLOSED,
    /** The QR code is damaged, forged or belongs to another match. */
    CHECK_IN_TOKEN_INVALID,
    CHECK_IN_TOKEN_EXPIRED,
    CHECK_IN_TOKEN_USED,
    /** Only the referee, a team owner/captain or a rostered player can do this (AC-18). */
    NOT_MATCH_PARTICIPANT,
    /** The player is not on the locked roster of this match. */
    NOT_ON_ROSTER,
    /** A no-show can only be reported once the match has started and while the report window is open. */
    NO_SHOW_REPORT_WINDOW_CLOSED,
    /** The reported player checked in, so they were not a no-show. */
    NO_SHOW_PLAYER_CHECKED_IN,
    NO_SHOW_ALREADY_REPORTED
}
