import type { getCopy } from "@ekipa/i18n";
import { ApiError } from "../api";

type Copy = ReturnType<typeof getCopy>;

/** Stable server error codes (see ErrorProblem in packages/contracts/openapi.yaml). */
export type ApiErrorCode =
  | "EMAIL_NOT_CONFIGURED"
  | "SMS_NOT_CONFIGURED"
  | "SMS_RATE_LIMITED"
  | "PHONE_CODE_INVALID"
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
  | "NO_SHOW_ALREADY_REPORTED";

export const MESSAGE_KEYS: Record<ApiErrorCode, keyof Copy> = {
  EMAIL_NOT_CONFIGURED: "emailUnavailable",
  SMS_NOT_CONFIGURED: "smsUnavailable",
  SMS_RATE_LIMITED: "smsRateLimited",
  PHONE_CODE_INVALID: "phoneCodeInvalid",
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
