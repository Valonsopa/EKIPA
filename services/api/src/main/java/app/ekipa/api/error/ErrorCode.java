package app.ekipa.api.error;

/** Stable error codes returned in the {@code code} field of problem responses. */
public enum ErrorCode {
    // ---- Generic codes (launch-polish contract section 1). Every problem response carries a code; when no
    // specific code applies, the handler picks one of these from the HTTP status (see forStatus).
    /** 400: bean validation failed; the response lists {@code fieldErrors} [{field, code}]. */
    VALIDATION_FAILED,
    /** 400: the request is malformed or not acceptable for another reason. */
    BAD_REQUEST,
    /** 401: missing, invalid or expired session. */
    UNAUTHENTICATED,
    /** 401: wrong email or password. */
    INVALID_CREDENTIALS,
    /** 403: the account has not verified its email address (sign-in, or an action that needs it). */
    EMAIL_NOT_VERIFIED,
    /** 403: not allowed (not the owner, not a captain, blocked, not staff). */
    FORBIDDEN,
    /** 404. */
    NOT_FOUND,
    /** 405: the HTTP method is not supported on this path. */
    METHOD_NOT_ALLOWED,
    /** 409: another state conflict. */
    CONFLICT,
    /** 415: the request body is not JSON. */
    UNSUPPORTED_MEDIA_TYPE,
    /** 422: the request is well-formed but breaks a business rule. */
    UNPROCESSABLE,
    /** 429: per-user action limit reached; the response carries Retry-After (seconds). */
    RATE_LIMITED,
    /** 503: a dependency is not available. */
    SERVICE_UNAVAILABLE,
    /** 500: unexpected server error (details are only in the server log). */
    INTERNAL_ERROR,

    // ---- Accounts
    /** 409: registration with an email address that already has an account. */
    EMAIL_TAKEN,
    /** 409: registration with a username that is already used. */
    USERNAME_TAKEN,
    /** 400: the email verification code is wrong, used up or expired; ask for a new one. */
    VERIFICATION_CODE_INVALID,
    /** 400: the password reset code is wrong, used up or expired. */
    RESET_CODE_INVALID,

    // ---- Activities, official teams
    /** 422: team/squad/match/post for a sport the user has not added to the profile. */
    ACTIVITY_NOT_ON_PROFILE,
    /** 422: creating an official team needs an admin-granted creator licence or the Gold I rank in the activity. */
    TEAM_CREATOR_LICENCE_REQUIRED,
    /** 409: an active official team already uses this name. */
    TEAM_NAME_TAKEN,

    // ---- Casual matches
    /** 409: the match has no free place (join the waitlist instead). */
    MATCH_FULL,
    /** 409: the match already started (or is no longer upcoming), so this is no longer possible. */
    MATCH_STARTED,
    /** 422: the end is not after the start. */
    MATCH_TIME_INVALID,
    /** 422: the start is less than the minimum lead time (15 minutes) ahead. */
    MATCH_START_TOO_SOON,
    /** 422: the start is more than the maximum (30 days) ahead. */
    MATCH_START_TOO_FAR,
    /** 409: the user already plays in another match during this time. */
    MATCH_TIME_CONFLICT,

    EMAIL_NOT_CONFIGURED,
    SMS_NOT_CONFIGURED,
    SMS_RATE_LIMITED,
    PHONE_CODE_INVALID,
    /** Too many sign-in or code attempts from this address or for this account; wait for Retry-After seconds. */
    TOO_MANY_ATTEMPTS,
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
    NO_SHOW_ALREADY_REPORTED,
    /** Only the tournament organiser (or a super admin, for disputes) can do this. */
    TOURNAMENT_ORGANISER_ONLY,
    /** Teams can only register, and the organiser can only start, while registration is open. */
    TOURNAMENT_NOT_OPEN,
    /** The registered teams do not fit the chosen format (too few teams for the groups or the bracket). */
    TOURNAMENT_SETUP_INVALID,
    /** Staff cancelled the tournament: nothing about it can change any more. */
    TOURNAMENT_CANCELLED,
    /** The fixture's teams are not known yet, or it is a bye. */
    FIXTURE_NOT_READY,
    /** Only the assigned referee, the organiser or an owner/captain of the two teams can submit a score (AC-17). */
    FIXTURE_OFFICIALS_ONLY,
    /** Only the assigned referee or the organiser can confirm a result (AC-17). */
    RESULT_CONFIRM_FORBIDDEN,
    /** The caller plays for one of the two teams, so they cannot confirm the result or decide its dispute. */
    OFFICIAL_PLAYS_IN_FIXTURE,
    /** Only an owner or captain of one of the two teams can dispute a result. */
    DISPUTE_TEAMS_ONLY,
    /** A different score was already submitted for this fixture. */
    RESULT_ALREADY_SUBMITTED,
    /** No score has been submitted for this fixture yet. */
    RESULT_NOT_SUBMITTED,
    /** The result is disputed: it cannot be confirmed and changes no rating until the dispute is resolved (AC-15). */
    RESULT_DISPUTED,
    /** The result is already verified and final. */
    RESULT_ALREADY_VERIFIED,
    /** A knockout game needs a winner. */
    KNOCKOUT_DRAW_NOT_ALLOWED,
    /** This result was already disputed once. */
    DISPUTE_ALREADY_OPENED,
    /** The dispute cannot move to that state (OPEN -> UNDER_REVIEW -> RESOLVED or REJECTED). */
    DISPUTE_INVALID_TRANSITION,
    /** The activity has no active rating season, so no result can be verified. */
    NO_ACTIVE_SEASON,
    SEASON_ALREADY_ENDED,
    /** Steam linking is switched off because APP_PUBLIC_BASE_URL is not configured (AC-21). */
    STEAM_UNAVAILABLE,
    /** The user already has a Steam account linked; unlink it first (one Steam account per user). */
    STEAM_ALREADY_LINKED,
    /** This Steam account is already linked to another EKIPA user. */
    STEAM_ACCOUNT_IN_USE,
    /** The Steam sign-in response was incomplete, tampered with, replayed or for another link. */
    STEAM_LINK_INVALID,
    /** The Steam link was started too long ago; start again. */
    STEAM_LINK_EXPIRED,
    /** Steam did not confirm the sign-in (check_authentication failed or Steam could not be reached). */
    STEAM_VERIFICATION_FAILED,
    /** The app return address is not on the allowed list. */
    STEAM_REDIRECT_NOT_ALLOWED,
    /** Identity verification is switched off until the legal review is done (AC-23). */
    IDENTITY_VERIFICATION_UNAVAILABLE,
    FRIEND_REQUESTS_CLOSED,
    /** The account is suspended: it can read, appeal, manage its sessions and its deletion, but not act (AC-19). */
    ACCOUNT_SUSPENDED,
    /** The account is muted: it cannot publish posts, matches, teams, squads, invitations or profile text (AC-19). */
    ACCOUNT_MUTED,
    /** Users cannot report themselves or their own posts, matches and teams. */
    REPORT_SELF_NOT_ALLOWED,
    /** The caller already has an open report about this user, post, match or team. */
    REPORT_ALREADY_OPEN,
    /** The report was already decided (actioned or dismissed). */
    REPORT_ALREADY_CLOSED,
    /** This decision was already appealed once. */
    APPEAL_ALREADY_FILED,
    /** Only a warning, mute or suspension can be appealed, and only by the person it was taken against. */
    APPEAL_NOT_ALLOWED,
    /** The appeal was already decided. */
    APPEAL_ALREADY_DECIDED,
    /** The moderator who took the decision cannot decide its appeal (a super admin can). */
    APPEAL_REVIEWER_CONFLICT,
    /** Account deletion is already scheduled. */
    ACCOUNT_DELETION_ALREADY_REQUESTED,
    /** There is no scheduled account deletion to cancel. */
    ACCOUNT_DELETION_NOT_REQUESTED,
    /** The password given to confirm the request is wrong. */
    PASSWORD_CONFIRMATION_FAILED;

    /** The generic code for an HTTP status, used when no specific code was given. */
    public static ErrorCode forStatus(int status) {
        return switch (status) {
            case 400 -> BAD_REQUEST;
            case 401 -> UNAUTHENTICATED;
            case 403 -> FORBIDDEN;
            case 404 -> NOT_FOUND;
            case 405 -> METHOD_NOT_ALLOWED;
            case 409 -> CONFLICT;
            case 415 -> UNSUPPORTED_MEDIA_TYPE;
            case 422 -> UNPROCESSABLE;
            case 429 -> RATE_LIMITED;
            case 503 -> SERVICE_UNAVAILABLE;
            default -> status >= 500 ? INTERNAL_ERROR : BAD_REQUEST;
        };
    }
}
