import { getCopy, type Locale } from "@ekipa/i18n";
import fs from "node:fs";
import path from "node:path";
import { ApiError, MalformedResponseError, NetworkError, getMatch, register } from "../../api";
import { describeError, ERROR_MESSAGES, errorMessage } from "../errorMessages";

jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(async () =>
    JSON.stringify({
      sessionId: "s",
      accessToken: "a",
      refreshToken: "r",
      accessExpiresAt: "2030-01-01T00:00:00Z",
      refreshExpiresAt: "2030-01-01T00:00:00Z",
    }),
  ),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));

const LOCALES: Locale[] = ["sq", "mk", "en"];

function serverCodes(): string[] {
  const source = fs.readFileSync(
    path.resolve(__dirname, "../../../../../services/api/src/main/java/app/ekipa/api/error/ErrorCode.java"),
    "utf8",
  );
  const enumStart = source.indexOf("{", source.indexOf("enum ErrorCode"));
  const body = source.slice(enumStart + 1, source.lastIndexOf("}"));
  return body
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\/\/.*$/gm, "")
    .split(/[,;]/)
    .map((part) => part.trim())
    .filter((part) => /^[A-Z][A-Z0-9_]*$/.test(part));
}

const CONTRACT_CODES = [
  "VALIDATION_FAILED",
  "UNAUTHENTICATED",
  "EMAIL_NOT_VERIFIED",
  "INVALID_CREDENTIALS",
  "EMAIL_TAKEN",
  "USERNAME_TAKEN",
  "FORBIDDEN",
  "NOT_FOUND",
  "RATE_LIMITED",
  "TEAM_CREATOR_LICENCE_REQUIRED",
  "ACTIVITY_NOT_ON_PROFILE",
  "TEAM_NAME_TAKEN",
  "MATCH_FULL",
  "MATCH_STARTED",
  "CONFLICT",
];

function jsonResponse(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  const all: Record<string, string> = { "content-type": "application/problem+json", ...headers };
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (name: string) => all[name.toLowerCase()] ?? null },
    json: async () => body,
  } as unknown as Response;
}

describe("error mapping", () => {
  const originalFetch = global.fetch;
  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("knows every error code the server can send and the contract codes", () => {
    const known = Object.keys(ERROR_MESSAGES);
    const server = serverCodes();
    expect(server.length).toBeGreaterThan(4);
    for (const code of server) expect(known).toContain(code);
    for (const code of CONTRACT_CODES) expect(known).toContain(code);
    for (const code of known) expect([...server, ...CONTRACT_CODES]).toContain(code);
  });

  it("maps each code to non-empty translated text, never the server's detail", () => {
    for (const locale of LOCALES) {
      const copy = getCopy(locale);
      for (const code of Object.keys(ERROR_MESSAGES)) {
        const message = errorMessage(new ApiError("ignored English detail", 409, code), copy, "fallback");
        expect(message).not.toBe("ignored English detail");
        expect(message.length).toBeGreaterThan(3);
      }
    }
    const sq = getCopy("sq");
    expect(errorMessage(new ApiError("x", 422, "TEAM_CREATOR_LICENCE_REQUIRED"), sq)).toBe(
      sq.errors.teamCreatorLicenceRequired,
    );
    expect(errorMessage(new ApiError("x", 409, "MATCH_FULL"), getCopy("mk"))).toBe(getCopy("mk").errors.matchFull);
  });

  it("falls back to the HTTP status when the code is unknown or missing", () => {
    const en = getCopy("en");
    expect(errorMessage(new ApiError("x", 404, "SOMETHING_NEW"), en, "fallback")).toBe(en.errors.notFound);
    expect(errorMessage(new ApiError("x", 403), en)).toBe(en.errors.forbidden);
    expect(errorMessage(new ApiError("x", 500), en)).toBe(en.errors.server);
    expect(errorMessage(new ApiError("x", 503), en)).toBe(en.errors.serviceUnavailable);
    expect(errorMessage(new ApiError("x", 400), en, "Screen sentence")).toBe("Screen sentence");
    expect(errorMessage(new ApiError("x", 400), en)).toBe(en.errors.generic);
  });

  it("tells offline, malformed and server failures apart", () => {
    const en = getCopy("en");
    const offline = describeError(new NetworkError(), en);
    const malformed = describeError(new MalformedResponseError(), en);
    const server = describeError(new ApiError("x", 500), en);
    expect(offline.kind).toBe("offline");
    expect(offline.message).toBe(en.errors.offline);
    expect(malformed.kind).toBe("malformed");
    expect(malformed.message).toBe(en.errors.malformed);
    expect(server.kind).toBe("server");
    expect(new Set([offline.message, malformed.message, server.message]).size).toBe(3);
  });

  it("puts field errors on the right field", () => {
    const sq = getCopy("sq");
    const failure = new ApiError("x", 400, "VALIDATION_FAILED", [
      { field: "name", code: "TOO_SHORT" },
      { field: "description", code: "TOO_LONG" },
    ]);
    const described = describeError(failure, sq);
    expect(described.message).toBe(sq.errors.validation);
    expect(described.fieldErrors).toEqual({ name: sq.errors.fieldTooShort, description: sq.errors.fieldTooLong });
  });

  it("reads code, field errors and Retry-After from a problem+json response", async () => {
    global.fetch = jest.fn(async () =>
      jsonResponse(429, { title: "Too Many Requests", code: "RATE_LIMITED" }, { "retry-after": "42" }),
    ) as typeof fetch;
    const failure = await getMatch("m1").catch((reason: unknown) => reason);
    expect(failure).toBeInstanceOf(ApiError);
    expect((failure as ApiError).retryAfterSeconds).toBe(42);
    expect(errorMessage(failure, getCopy("en"))).toBe("Too many tries. Try again in 42 seconds.");

    global.fetch = jest.fn(async () =>
      jsonResponse(400, { code: "VALIDATION_FAILED", fieldErrors: [{ field: "username", code: "REQUIRED" }] }),
    ) as typeof fetch;
    const invalid = await register({
      email: "player@example.test",
      password: "Secure-test-password-2026",
      username: "",
      displayName: "Player",
      locale: "sq",
      ageConfirmed: true,
    }).catch((reason: unknown) => reason);
    expect((invalid as ApiError).fieldErrors).toEqual([{ field: "username", code: "REQUIRED" }]);
  });

  it("turns a failed fetch into NetworkError and an unreadable body into MalformedResponseError", async () => {
    global.fetch = jest.fn(async () => {
      throw new TypeError("Network request failed");
    }) as typeof fetch;
    await expect(getMatch("m1")).rejects.toBeInstanceOf(NetworkError);

    global.fetch = jest.fn(async () => ({
      ok: true,
      status: 200,
      headers: { get: () => "application/json" },
      json: async () => {
        throw new SyntaxError("Unexpected token <");
      },
    }) as unknown as Response) as typeof fetch;
    await expect(getMatch("m1")).rejects.toBeInstanceOf(MalformedResponseError);
  });
});
