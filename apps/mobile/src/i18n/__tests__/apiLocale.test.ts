import { ApiError, fetchActivities, setApiLocale } from "../../api";
import { describeError, errorMessage } from "../errorMessages";
import { getCopy, type Locale } from "@ekipa/i18n";

function ok(body: unknown): Response {
  return { ok: true, status: 200, headers: { get: () => "application/json" }, json: async () => body } as unknown as Response;
}

describe("the language the API is asked for", () => {
  const originalFetch = global.fetch;
  afterEach(() => {
    global.fetch = originalFetch;
    setApiLocale(null);
  });

  it("sends the app language as Accept-Language and as the locale parameter, and follows a switch", async () => {
    const fetchMock = jest.fn(async () => ok([]));
    global.fetch = fetchMock as unknown as typeof fetch;
    for (const locale of ["mk", "en", "sq"] as Locale[]) {
      setApiLocale(locale);
      await fetchActivities(locale);
      const [url, init] = fetchMock.mock.calls[fetchMock.mock.calls.length - 1] as unknown as [string, RequestInit];
      expect(url).toContain(`locale=${locale}`);
      expect((init.headers as Record<string, string>)["Accept-Language"]).toBe(locale);
    }
  });

  it("sends no Accept-Language before a language is chosen", async () => {
    const fetchMock = jest.fn(async () => ok([]));
    global.fetch = fetchMock as unknown as typeof fetch;
    await fetchActivities("sq");
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit | undefined];
    expect((init?.headers as Record<string, string> | undefined)?.["Accept-Language"]).toBeUndefined();
  });
});

describe("error text follows the language, never the server's detail", () => {
  it("the same code reads differently in sq, mk and en, and rate limits count seconds correctly", () => {
    const error = new ApiError("English detail from the server", 409, "MATCH_FULL");
    const texts = (["sq", "mk", "en"] as Locale[]).map((locale) => errorMessage(error, getCopy(locale)));
    expect(new Set(texts).size).toBe(3);
    for (const text of texts) expect(text).not.toContain("English detail");

    const limited = (locale: Locale, seconds: number) =>
      describeError(new ApiError("x", 429, "RATE_LIMITED", [], seconds), getCopy(locale)).message;
    expect(limited("en", 1)).toContain("1 second.");
    expect(limited("en", 5)).toContain("5 seconds");
    expect(limited("mk", 21)).toContain("21 секунда");
    expect(limited("mk", 3)).toContain("3 секунди");
  });
});
