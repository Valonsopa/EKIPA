import { cookies } from "next/headers";
import { forwardToApi } from "../admin-api";

jest.mock("next/headers", () => ({ cookies: jest.fn() }));

type FakeJar = {
  get: (name: string) => { value: string } | undefined;
  set: (name: string, value: string, options?: unknown) => void;
  values: Map<string, string>;
};

function fakeJar(initial: Record<string, string>): FakeJar {
  const values = new Map(Object.entries(initial));
  return {
    values,
    get: (name) => {
      const value = values.get(name);
      return value === undefined ? undefined : { value };
    },
    set: (name, value) => {
      values.set(name, value);
    },
  };
}

function future(minutes: number): string {
  return new Date(Date.now() + minutes * 60_000).toISOString();
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

const mockedCookies = cookies as unknown as jest.Mock;

describe("forwardToApi", () => {
  let fetchSpy: jest.SpyInstance;

  beforeEach(() => {
    fetchSpy = jest.spyOn(globalThis, "fetch");
  });

  afterEach(() => {
    jest.restoreAllMocks();
    mockedCookies.mockReset();
  });

  it("returns 401 without calling the API when there is no access cookie", async () => {
    mockedCookies.mockResolvedValue(fakeJar({}));

    const response = await forwardToApi("/v1/admin/creator-licenses");

    expect(response.status).toBe(401);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("refreshes an expired access token, stores both new cookies and retries with the new token", async () => {
    const jar = fakeJar({
      ekipa_admin_access: "old-access",
      ekipa_admin_refresh: "old-refresh",
    });
    mockedCookies.mockResolvedValue(jar);
    fetchSpy
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(
        json({
          accessToken: "new-access",
          refreshToken: "new-refresh",
          accessExpiresAt: future(15),
          refreshExpiresAt: future(60 * 24),
        }),
      )
      .mockResolvedValueOnce(json({ ok: true }));

    const response = await forwardToApi("/v1/admin/creator-licenses");

    expect(response.status).toBe(200);
    expect(fetchSpy).toHaveBeenCalledTimes(3);
    const [retryUrl, retryInit] = fetchSpy.mock.calls[2] as [URL, RequestInit];
    expect(String(retryUrl)).toBe("http://localhost:8080/v1/admin/creator-licenses");
    expect(new Headers(retryInit.headers).get("Authorization")).toBe("Bearer new-access");
    expect(jar.values.get("ekipa_admin_access")).toBe("new-access");
    expect(jar.values.get("ekipa_admin_refresh")).toBe("new-refresh");
  });

  it("returns 502 when the API cannot be reached", async () => {
    mockedCookies.mockResolvedValue(fakeJar({ ekipa_admin_access: "access" }));
    fetchSpy.mockRejectedValueOnce(new TypeError("fetch failed"));

    const response = await forwardToApi("/v1/admin/creator-licenses");

    expect(response.status).toBe(502);
    expect(await response.json()).toMatchObject({
      status: 502,
      detail: "The EKIPA API is unavailable.",
    });
  });
});
