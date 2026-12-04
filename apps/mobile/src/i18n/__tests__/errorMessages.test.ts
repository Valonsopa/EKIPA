import { getCopy, type Locale } from "@ekipa/i18n";
import { ApiError, register } from "../../api";
import fs from "node:fs";
import path from "node:path";
import { errorMessage, MESSAGE_KEYS, type ApiErrorCode } from "../errorMessages";

jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));

const LOCALES: Locale[] = ["sq", "mk", "en"];

describe("server error codes", () => {
  const originalFetch = global.fetch;

  afterAll(() => {
    global.fetch = originalFetch;
  });

  it("maps every stable server error code to translated text in each language", () => {
    const expected: Record<ApiErrorCode, keyof ReturnType<typeof getCopy>> = {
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
    for (const locale of LOCALES) {
      const copy = getCopy(locale);
      for (const [code, key] of Object.entries(expected)) {
        expect(errorMessage(new ApiError("ignored English detail", 400, code), copy, copy.authError)).toBe(
          copy[key],
        );
      }
    }
    expect(getCopy("sq").smsRateLimited).not.toBe(getCopy("mk").smsRateLimited);
    expect(getCopy("mk").smsRateLimited).not.toBe(getCopy("en").smsRateLimited);
  });

  it("knows every error code the server can send (ErrorCode.java)", () => {
    const source = fs.readFileSync(
      path.resolve(__dirname, "../../../../../services/api/src/main/java/app/ekipa/api/error/ErrorCode.java"),
      "utf8",
    );
    const enumStart = source.indexOf("{", source.indexOf("enum ErrorCode"));
    const body = source.slice(enumStart + 1, source.lastIndexOf("}"));
    const serverCodes = body
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/\/\/.*$/gm, "")
      .split(/[,;]/)
      .map((part) => part.trim())
      .filter((part) => /^[A-Z][A-Z0-9_]*$/.test(part));
    expect(serverCodes.length).toBeGreaterThan(4);
    expect([...serverCodes].sort()).toEqual(Object.keys(MESSAGE_KEYS).sort());
  });

  it("falls back to the given translated text and never shows server text", () => {
    const copy = getCopy("mk");
    expect(errorMessage(new ApiError("Server said no", 500), copy, copy.authError)).toBe(copy.authError);
    expect(errorMessage(new ApiError("Server said no", 400, "UNKNOWN_CODE"), copy, copy.authError)).toBe(
      copy.authError,
    );
    expect(errorMessage(new Error("network"), copy, copy.authError)).toBe(copy.authError);
  });

  it("reads the code from a problem+json response", async () => {
    global.fetch = jest.fn(async () => ({
      ok: false,
      status: 503,
      headers: { get: () => "application/problem+json" },
      json: async () => ({ title: "Service Unavailable", status: 503, code: "EMAIL_NOT_CONFIGURED" }),
    }) as unknown as Response) as typeof fetch;

    const failure = await register({
      email: "player@example.test",
      password: "Secure-test-password-2026",
      username: "player",
      displayName: "Player",
      locale: "sq",
      ageConfirmed: true,
    }).catch((reason: unknown) => reason);

    expect(failure).toBeInstanceOf(ApiError);
    expect((failure as ApiError).code).toBe("EMAIL_NOT_CONFIGURED");
    expect(errorMessage(failure, getCopy("sq"), getCopy("sq").authError)).toBe(getCopy("sq").emailUnavailable);
  });
});
