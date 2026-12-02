import { getCopy, type Locale } from "@ekipa/i18n";
import { ApiError, register } from "../../api";
import { errorMessage, type ApiErrorCode } from "../errorMessages";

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
    const expected: Record<ApiErrorCode, "emailUnavailable" | "smsUnavailable" | "smsRateLimited" | "phoneCodeInvalid"> = {
      EMAIL_NOT_CONFIGURED: "emailUnavailable",
      SMS_NOT_CONFIGURED: "smsUnavailable",
      SMS_RATE_LIMITED: "smsRateLimited",
      PHONE_CODE_INVALID: "phoneCodeInvalid",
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
