import type { getCopy } from "@ekipa/i18n";
import { ApiError } from "../api";

type Copy = ReturnType<typeof getCopy>;

/** Stable server error codes (see ErrorProblem in packages/contracts/openapi.yaml). */
export type ApiErrorCode =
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

export const MESSAGE_KEYS: Record<ApiErrorCode, keyof Copy> = {
  EMAIL_NOT_CONFIGURED: "emailUnavailable",
  SMS_NOT_CONFIGURED: "smsUnavailable",
  SMS_RATE_LIMITED: "smsRateLimited",
  PHONE_CODE_INVALID: "phoneCodeInvalid",
  TOO_MANY_ATTEMPTS: "errorTooManyAttempts",
  TEAM_MATCH_TIME_CONFLICT: "errorTeamMatchTimeConflict",
  TEAM_ROSTER_LOCKED: "errorTeamRosterLocked",
  TEAM_MEMBERSHIP_EXISTS: "errorTeamMembershipExists",
  REFEREE_CONFLICT: "errorRefereeConflict",
  REFEREE_NOT_ASSIGNED: "errorRefereeNotAssigned",
  CHECK_IN_UNAVAILABLE: "errorCheckInUnavailable",
  CHECK_IN_WINDOW_CLOSED: "errorCheckInWindowClosed",
  CHECK_IN_TOKEN_INVALID: "errorCheckInTokenInvalid",
  CHECK_IN_TOKEN_EXPIRED: "errorCheckInTokenExpired",
  CHECK_IN_TOKEN_USED: "errorCheckInTokenUsed",
  NOT_MATCH_PARTICIPANT: "errorNotMatchParticipant",
  NOT_ON_ROSTER: "errorNotOnRoster",
  NO_SHOW_REPORT_WINDOW_CLOSED: "errorNoShowWindowClosed",
  NO_SHOW_PLAYER_CHECKED_IN: "errorNoShowCheckedIn",
  NO_SHOW_ALREADY_REPORTED: "errorNoShowAlreadyReported",
  TOURNAMENT_ORGANISER_ONLY: "errorTournamentOrganiserOnly",
  TOURNAMENT_NOT_OPEN: "errorTournamentNotOpen",
  TOURNAMENT_SETUP_INVALID: "errorTournamentSetupInvalid",
  TOURNAMENT_CANCELLED: "errorTournamentCancelled",
  FIXTURE_NOT_READY: "errorFixtureNotReady",
  FIXTURE_OFFICIALS_ONLY: "errorFixtureOfficialsOnly",
  RESULT_CONFIRM_FORBIDDEN: "errorResultConfirmForbidden",
  OFFICIAL_PLAYS_IN_FIXTURE: "errorOfficialPlaysInFixture",
  DISPUTE_TEAMS_ONLY: "errorDisputeTeamsOnly",
  RESULT_ALREADY_SUBMITTED: "errorResultAlreadySubmitted",
  RESULT_NOT_SUBMITTED: "errorResultNotSubmitted",
  RESULT_DISPUTED: "errorResultDisputed",
  RESULT_ALREADY_VERIFIED: "errorResultAlreadyVerified",
  KNOCKOUT_DRAW_NOT_ALLOWED: "errorKnockoutDrawNotAllowed",
  DISPUTE_ALREADY_OPENED: "errorDisputeAlreadyOpened",
  DISPUTE_INVALID_TRANSITION: "errorDisputeInvalidTransition",
  NO_ACTIVE_SEASON: "errorNoActiveSeason",
  SEASON_ALREADY_ENDED: "errorSeasonAlreadyEnded",
  STEAM_UNAVAILABLE: "errorSteamUnavailable",
  STEAM_ALREADY_LINKED: "errorSteamAlreadyLinked",
  STEAM_ACCOUNT_IN_USE: "errorSteamAccountInUse",
  STEAM_LINK_INVALID: "errorSteamLinkInvalid",
  STEAM_LINK_EXPIRED: "errorSteamLinkExpired",
  STEAM_VERIFICATION_FAILED: "errorSteamVerificationFailed",
  STEAM_REDIRECT_NOT_ALLOWED: "errorSteamRedirectNotAllowed",
  IDENTITY_VERIFICATION_UNAVAILABLE: "errorIdentityVerificationUnavailable",
  ACCOUNT_SUSPENDED: "errorAccountSuspended",
  ACCOUNT_MUTED: "errorAccountMuted",
  REPORT_SELF_NOT_ALLOWED: "errorReportSelf",
  REPORT_ALREADY_OPEN: "errorReportAlreadyOpen",
  REPORT_ALREADY_CLOSED: "errorReportAlreadyClosed",
  APPEAL_ALREADY_FILED: "errorAppealAlreadyFiled",
  APPEAL_NOT_ALLOWED: "errorAppealNotAllowed",
  APPEAL_ALREADY_DECIDED: "errorAppealAlreadyDecided",
  APPEAL_REVIEWER_CONFLICT: "errorAppealReviewerConflict",
  ACCOUNT_DELETION_ALREADY_REQUESTED: "errorAccountDeletionAlreadyRequested",
  ACCOUNT_DELETION_NOT_REQUESTED: "errorAccountDeletionNotRequested",
  PASSWORD_CONFIRMATION_FAILED: "errorPasswordConfirmationFailed",
};

function isApiErrorCode(code: string): code is ApiErrorCode {
  return Object.prototype.hasOwnProperty.call(MESSAGE_KEYS, code);
}

/**
 * Turns a failed request into translated text. The server sends a stable `code`, never
 * translated text; unknown errors fall back to the given translated message.
 */
export function errorMessage(reason: unknown, copy: Copy, fallback: string): string {
  if (reason instanceof ApiError && reason.code && isApiErrorCode(reason.code)) {
    const message = copy[MESSAGE_KEYS[reason.code]];
    if (typeof message === "string") return message;
  }
  return fallback;
}
