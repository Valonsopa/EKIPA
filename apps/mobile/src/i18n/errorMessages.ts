import { getCopy, type Locale } from "@ekipa/i18n";
import { ApiError, MalformedResponseError, NetworkError, SessionExpiredError, type FieldError } from "../api";
import { localeOfCopy, plural } from "../theme/format";

export type Copy = ReturnType<typeof getCopy>;

/**
 * Stable server error codes (ErrorCode.java, contract docs/design/launch-api-contract.md section 1). The phone app
 * never shows server text: a code maps to translated text here.
 */
export type ApiErrorCode =
  | "VALIDATION_FAILED"
  | "BAD_REQUEST"
  | "UNAUTHENTICATED"
  | "INVALID_CREDENTIALS"
  | "EMAIL_NOT_VERIFIED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "METHOD_NOT_ALLOWED"
  | "CONFLICT"
  | "UNSUPPORTED_MEDIA_TYPE"
  | "UNPROCESSABLE"
  | "RATE_LIMITED"
  | "SERVICE_UNAVAILABLE"
  | "INTERNAL_ERROR"
  | "EMAIL_TAKEN"
  | "USERNAME_TAKEN"
  | "VERIFICATION_CODE_INVALID"
  | "RESET_CODE_INVALID"
  | "ACTIVITY_NOT_ON_PROFILE"
  | "TEAM_CREATOR_LICENCE_REQUIRED"
  | "TEAM_NAME_TAKEN"
  | "MATCH_FULL"
  | "MATCH_STARTED"
  | "MATCH_TIME_INVALID"
  | "MATCH_START_TOO_SOON"
  | "MATCH_START_TOO_FAR"
  | "MATCH_TIME_CONFLICT"
  | "EMAIL_NOT_CONFIGURED"
  | "SMS_NOT_CONFIGURED"
  | "SMS_RATE_LIMITED"
  | "PHONE_CODE_INVALID"
  | "TOO_MANY_ATTEMPTS"
  | "TEAM_MATCH_TIME_CONFLICT"
  | "TEAM_ROSTER_LOCKED"
  | "TEAM_MEMBERSHIP_EXISTS"
  | "REFEREE_CONFLICT"
  | "REFEREE_NOT_ASSIGNED"
  | "CHECK_IN_UNAVAILABLE"
  | "CHECK_IN_WINDOW_CLOSED"
  | "CHECK_IN_TOKEN_INVALID"
  | "CHECK_IN_TOKEN_EXPIRED"
  | "CHECK_IN_TOKEN_USED"
  | "NOT_MATCH_PARTICIPANT"
  | "NOT_ON_ROSTER"
  | "NO_SHOW_REPORT_WINDOW_CLOSED"
  | "NO_SHOW_PLAYER_CHECKED_IN"
  | "NO_SHOW_ALREADY_REPORTED"
  | "TOURNAMENT_ORGANISER_ONLY"
  | "TOURNAMENT_NOT_OPEN"
  | "TOURNAMENT_SETUP_INVALID"
  | "TOURNAMENT_CANCELLED"
  | "FIXTURE_NOT_READY"
  | "FIXTURE_OFFICIALS_ONLY"
  | "RESULT_CONFIRM_FORBIDDEN"
  | "OFFICIAL_PLAYS_IN_FIXTURE"
  | "DISPUTE_TEAMS_ONLY"
  | "RESULT_ALREADY_SUBMITTED"
  | "RESULT_NOT_SUBMITTED"
  | "RESULT_DISPUTED"
  | "RESULT_ALREADY_VERIFIED"
  | "KNOCKOUT_DRAW_NOT_ALLOWED"
  | "DISPUTE_ALREADY_OPENED"
  | "DISPUTE_INVALID_TRANSITION"
  | "NO_ACTIVE_SEASON"
  | "SEASON_ALREADY_ENDED"
  | "STEAM_UNAVAILABLE"
  | "STEAM_ALREADY_LINKED"
  | "STEAM_ACCOUNT_IN_USE"
  | "STEAM_LINK_INVALID"
  | "STEAM_LINK_EXPIRED"
  | "STEAM_VERIFICATION_FAILED"
  | "STEAM_REDIRECT_NOT_ALLOWED"
  | "IDENTITY_VERIFICATION_UNAVAILABLE"
  | "FRIEND_REQUESTS_CLOSED"
  | "ACCOUNT_SUSPENDED"
  | "ACCOUNT_MUTED"
  | "REPORT_SELF_NOT_ALLOWED"
  | "REPORT_ALREADY_OPEN"
  | "REPORT_ALREADY_CLOSED"
  | "APPEAL_ALREADY_FILED"
  | "APPEAL_NOT_ALLOWED"
  | "APPEAL_ALREADY_DECIDED"
  | "APPEAL_REVIEWER_CONFLICT"
  | "ACCOUNT_DELETION_ALREADY_REQUESTED"
  | "ACCOUNT_DELETION_NOT_REQUESTED"
  | "PASSWORD_CONFIRMATION_FAILED";

/** One translated message per server code. */
export const ERROR_MESSAGES: Record<ApiErrorCode, (c: Copy) => string> = {
  VALIDATION_FAILED: (c) => c.errors.validation,
  BAD_REQUEST: (c) => c.errors.badRequest,
  UNAUTHENTICATED: (c) => c.errors.unauthenticated,
  INVALID_CREDENTIALS: (c) => c.errors.invalidCredentials,
  EMAIL_NOT_VERIFIED: (c) => c.errors.emailNotVerified,
  FORBIDDEN: (c) => c.errors.forbidden,
  NOT_FOUND: (c) => c.errors.notFound,
  METHOD_NOT_ALLOWED: (c) => c.errors.badRequest,
  CONFLICT: (c) => c.errors.conflict,
  UNSUPPORTED_MEDIA_TYPE: (c) => c.errors.badRequest,
  UNPROCESSABLE: (c) => c.errors.unprocessable,
  RATE_LIMITED: (c) => c.errors.rateLimitedSoon,
  SERVICE_UNAVAILABLE: (c) => c.errors.serviceUnavailable,
  INTERNAL_ERROR: (c) => c.errors.server,
  EMAIL_TAKEN: (c) => c.errors.emailTaken,
  USERNAME_TAKEN: (c) => c.errors.usernameTaken,
  VERIFICATION_CODE_INVALID: (c) => c.errors.verificationCodeInvalid,
  RESET_CODE_INVALID: (c) => c.errors.resetCodeInvalid,
  ACTIVITY_NOT_ON_PROFILE: (c) => c.errors.activityNotOnProfile,
  TEAM_CREATOR_LICENCE_REQUIRED: (c) => c.errors.teamCreatorLicenceRequired,
  TEAM_NAME_TAKEN: (c) => c.errors.teamNameTaken,
  MATCH_FULL: (c) => c.errors.matchFull,
  MATCH_STARTED: (c) => c.errors.matchStarted,
  MATCH_TIME_INVALID: (c) => c.errors.matchTimeInvalid,
  MATCH_START_TOO_SOON: (c) => c.errors.matchStartTooSoon,
  MATCH_START_TOO_FAR: (c) => c.errors.matchStartTooFar,
  MATCH_TIME_CONFLICT: (c) => c.errors.matchTimeConflict,
  EMAIL_NOT_CONFIGURED: (c) => c.emailUnavailable,
  SMS_NOT_CONFIGURED: (c) => c.smsUnavailable,
  SMS_RATE_LIMITED: (c) => c.smsRateLimited,
  PHONE_CODE_INVALID: (c) => c.phoneCodeInvalid,
  TOO_MANY_ATTEMPTS: (c) => c.errorTooManyAttempts,
  TEAM_MATCH_TIME_CONFLICT: (c) => c.errorTeamMatchTimeConflict,
  TEAM_ROSTER_LOCKED: (c) => c.errorTeamRosterLocked,
  TEAM_MEMBERSHIP_EXISTS: (c) => c.errorTeamMembershipExists,
  REFEREE_CONFLICT: (c) => c.errorRefereeConflict,
  REFEREE_NOT_ASSIGNED: (c) => c.errorRefereeNotAssigned,
  CHECK_IN_UNAVAILABLE: (c) => c.errorCheckInUnavailable,
  CHECK_IN_WINDOW_CLOSED: (c) => c.errorCheckInWindowClosed,
  CHECK_IN_TOKEN_INVALID: (c) => c.errorCheckInTokenInvalid,
  CHECK_IN_TOKEN_EXPIRED: (c) => c.errorCheckInTokenExpired,
  CHECK_IN_TOKEN_USED: (c) => c.errorCheckInTokenUsed,
  NOT_MATCH_PARTICIPANT: (c) => c.errorNotMatchParticipant,
  NOT_ON_ROSTER: (c) => c.errorNotOnRoster,
  NO_SHOW_REPORT_WINDOW_CLOSED: (c) => c.errorNoShowWindowClosed,
  NO_SHOW_PLAYER_CHECKED_IN: (c) => c.errorNoShowCheckedIn,
  NO_SHOW_ALREADY_REPORTED: (c) => c.errorNoShowAlreadyReported,
  TOURNAMENT_ORGANISER_ONLY: (c) => c.errorTournamentOrganiserOnly,
  TOURNAMENT_NOT_OPEN: (c) => c.errorTournamentNotOpen,
  TOURNAMENT_SETUP_INVALID: (c) => c.errorTournamentSetupInvalid,
  TOURNAMENT_CANCELLED: (c) => c.errorTournamentCancelled,
  FIXTURE_NOT_READY: (c) => c.errorFixtureNotReady,
  FIXTURE_OFFICIALS_ONLY: (c) => c.errorFixtureOfficialsOnly,
  RESULT_CONFIRM_FORBIDDEN: (c) => c.errorResultConfirmForbidden,
  OFFICIAL_PLAYS_IN_FIXTURE: (c) => c.errorOfficialPlaysInFixture,
  DISPUTE_TEAMS_ONLY: (c) => c.errorDisputeTeamsOnly,
  RESULT_ALREADY_SUBMITTED: (c) => c.errorResultAlreadySubmitted,
  RESULT_NOT_SUBMITTED: (c) => c.errorResultNotSubmitted,
  RESULT_DISPUTED: (c) => c.errorResultDisputed,
  RESULT_ALREADY_VERIFIED: (c) => c.errorResultAlreadyVerified,
  KNOCKOUT_DRAW_NOT_ALLOWED: (c) => c.errorKnockoutDrawNotAllowed,
  DISPUTE_ALREADY_OPENED: (c) => c.errorDisputeAlreadyOpened,
  DISPUTE_INVALID_TRANSITION: (c) => c.errorDisputeInvalidTransition,
  NO_ACTIVE_SEASON: (c) => c.errorNoActiveSeason,
  SEASON_ALREADY_ENDED: (c) => c.errorSeasonAlreadyEnded,
  STEAM_UNAVAILABLE: (c) => c.errorSteamUnavailable,
  STEAM_ALREADY_LINKED: (c) => c.errorSteamAlreadyLinked,
  STEAM_ACCOUNT_IN_USE: (c) => c.errorSteamAccountInUse,
  STEAM_LINK_INVALID: (c) => c.errorSteamLinkInvalid,
  STEAM_LINK_EXPIRED: (c) => c.errorSteamLinkExpired,
  STEAM_VERIFICATION_FAILED: (c) => c.errorSteamVerificationFailed,
  STEAM_REDIRECT_NOT_ALLOWED: (c) => c.errorSteamRedirectNotAllowed,
  IDENTITY_VERIFICATION_UNAVAILABLE: (c) => c.errorIdentityVerificationUnavailable,
  FRIEND_REQUESTS_CLOSED: (c) => c.errorFriendRequestsClosed,
  ACCOUNT_SUSPENDED: (c) => c.errorAccountSuspended,
  ACCOUNT_MUTED: (c) => c.errorAccountMuted,
  REPORT_SELF_NOT_ALLOWED: (c) => c.errorReportSelf,
  REPORT_ALREADY_OPEN: (c) => c.errorReportAlreadyOpen,
  REPORT_ALREADY_CLOSED: (c) => c.errorReportAlreadyClosed,
  APPEAL_ALREADY_FILED: (c) => c.errorAppealAlreadyFiled,
  APPEAL_NOT_ALLOWED: (c) => c.errorAppealNotAllowed,
  APPEAL_ALREADY_DECIDED: (c) => c.errorAppealAlreadyDecided,
  APPEAL_REVIEWER_CONFLICT: (c) => c.errorAppealReviewerConflict,
  ACCOUNT_DELETION_ALREADY_REQUESTED: (c) => c.errorAccountDeletionAlreadyRequested,
  ACCOUNT_DELETION_NOT_REQUESTED: (c) => c.errorAccountDeletionNotRequested,
  PASSWORD_CONFIRMATION_FAILED: (c) => c.errorPasswordConfirmationFailed,
};

function isApiErrorCode(code: string): code is ApiErrorCode {
  return Object.prototype.hasOwnProperty.call(ERROR_MESSAGES, code);
}

/** What kind of failure this was, so screens can pick an icon or a retry. */
export type ErrorKind = "offline" | "malformed" | "session" | "server" | "client";

export type DescribedError = {
  kind: ErrorKind;
  /** Short title for full-screen error states (offline only; others use the generic title). */
  title?: string;
  message: string;
  /** VALIDATION_FAILED: translated message per request field name. */
  fieldErrors: Readonly<Record<string, string>>;
};

function fieldMessage(code: FieldError["code"], c: Copy): string {
  switch (code) {
    case "REQUIRED":
      return c.errors.fieldRequired;
    case "TOO_SHORT":
      return c.errors.fieldTooShort;
    case "TOO_LONG":
      return c.errors.fieldTooLong;
    case "INVALID_FORMAT":
      return c.errors.fieldInvalidFormat;
    default:
      return c.errors.fieldInvalid;
  }
}

function byStatus(status: number, c: Copy): string | undefined {
  if (status === 401) return c.errors.unauthenticated;
  if (status === 403) return c.errors.forbidden;
  if (status === 404) return c.errors.notFound;
  if (status === 409) return c.errors.conflict;
  if (status === 429) return c.errors.rateLimitedSoon;
  if (status === 503) return c.errors.serviceUnavailable;
  if (status >= 500) return c.errors.server;
  return undefined;
}

/**
 * The one error mapping of the phone app (spec 10.5): by server `code` first (with field errors on the right
 * field), then by HTTP status, then network vs malformed response vs anything else. `fallback` is a
 * translated, screen-specific sentence used when neither the code nor the status says more.
 */
export function describeError(reason: unknown, copy: Copy, fallback?: string): DescribedError {
  const none: Readonly<Record<string, string>> = {};
  if (reason instanceof NetworkError) {
    return { kind: "offline", title: copy.errors.offlineTitle, message: copy.errors.offline, fieldErrors: none };
  }
  if (reason instanceof MalformedResponseError) {
    return { kind: "malformed", message: copy.errors.malformed, fieldErrors: none };
  }
  if (reason instanceof SessionExpiredError) {
    return { kind: "session", message: copy.errors.unauthenticated, fieldErrors: none };
  }
  if (reason instanceof ApiError) {
    const fieldErrors: Record<string, string> = {};
    for (const item of reason.fieldErrors) fieldErrors[item.field] = fieldMessage(item.code, copy);
    const kind: ErrorKind = reason.status >= 500 ? "server" : "client";
    if (reason.code && (reason.code === "RATE_LIMITED" || reason.code === "TOO_MANY_ATTEMPTS") && reason.retryAfterSeconds) {
      return { kind, message: plural(localeOfCopy(copy), reason.retryAfterSeconds, { one: copy.errors.rateLimitedOne, other: copy.errors.rateLimitedOther }, {}, "seconds"), fieldErrors };
    }
    if (reason.code && isApiErrorCode(reason.code)) {
      // A generic status-level code says less than the screen's own sentence; prefer the fallback for those.
      const generic = reason.code === "BAD_REQUEST" || reason.code === "UNPROCESSABLE";
      return { kind, message: generic && fallback ? fallback : ERROR_MESSAGES[reason.code](copy), fieldErrors };
    }
    const status = byStatus(reason.status, copy);
    return { kind, message: status ?? fallback ?? copy.errors.generic, fieldErrors };
  }
  return { kind: "client", message: fallback ?? copy.errors.generic, fieldErrors: none };
}

/** Translated text for a failed request (see `describeError`). */
export function errorMessage(reason: unknown, copy: Copy, fallback?: string): string {
  return describeError(reason, copy, fallback).message;
}

/** Same as `errorMessage`, by locale. */
export function errorText(reason: unknown, locale: Locale, fallback?: string): string {
  return errorMessage(reason, getCopy(locale), fallback);
}

/** True when the server says the email address still needs verifying. */
export function isEmailNotVerified(reason: unknown): boolean {
  return reason instanceof ApiError && reason.code === "EMAIL_NOT_VERIFIED";
}
