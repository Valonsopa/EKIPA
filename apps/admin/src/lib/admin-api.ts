import { cookies } from "next/headers";
import { NextResponse } from "next/server";

const ACCESS_COOKIE = "ekipa_admin_access";
const REFRESH_COOKIE = "ekipa_admin_refresh";

type TokenResponse = {
  accessToken: string;
  refreshToken: string;
  accessExpiresAt: string;
  refreshExpiresAt: string;
};

function parseTokenResponse(value: unknown): TokenResponse | null {
  if (!value || typeof value !== "object") return null;
  const tokens = value as Record<string, unknown>;
  if (
    typeof tokens.accessToken !== "string" || !tokens.accessToken
    || typeof tokens.refreshToken !== "string" || !tokens.refreshToken
    || typeof tokens.accessExpiresAt !== "string"
    || typeof tokens.refreshExpiresAt !== "string"
    || !Number.isFinite(Date.parse(tokens.accessExpiresAt))
    || !Number.isFinite(Date.parse(tokens.refreshExpiresAt))
    || Date.parse(tokens.accessExpiresAt) <= Date.now()
    || Date.parse(tokens.refreshExpiresAt) <= Date.now()
  ) return null;
  return {
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
    accessExpiresAt: tokens.accessExpiresAt,
    refreshExpiresAt: tokens.refreshExpiresAt,
  };
}

function apiUrl(path: string): URL {
  const base = process.env.EKIPA_API_URL ?? "http://localhost:8080";
  const url = new URL(path, base.endsWith("/") ? base : `${base}/`);
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("EKIPA_API_URL must use HTTP or HTTPS");
  }
  return url;
}

function cookieOptions(expires: string) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict" as const,
    path: "/",
    expires: new Date(expires),
  };
}

function clearSessionCookieJar(jar: Awaited<ReturnType<typeof cookies>>) {
  const options = {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict" as const,
    path: "/",
    expires: new Date(0),
  };
  jar.set(ACCESS_COOKIE, "", options);
  jar.set(REFRESH_COOKIE, "", options);
}

export function problem(status: number, detail: string) {
  return NextResponse.json(
    { type: "about:blank", title: status === 401 ? "Unauthorized" : "Request failed", status, detail },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

export async function forwardToApi(
  path: string,
  init: RequestInit = {},
): Promise<Response> {
  const jar = await cookies();
  let accessToken = jar.get(ACCESS_COOKIE)?.value;
  const refreshToken = jar.get(REFRESH_COOKIE)?.value;
  if (!accessToken) return problem(401, "Authentication required");

  const send = (token: string) => fetch(apiUrl(path), {
    ...init,
    headers: {
      Accept: "application/json",
      ...init.headers,
      Authorization: `Bearer ${token}`,
    },
    cache: "no-store",
  });

  try {
    let response = await send(accessToken);
    if (response.status !== 401 || !refreshToken) return response;

    const refreshed = await fetch(apiUrl("/v1/auth/refresh"), {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ refreshToken }),
      cache: "no-store",
    });
    if (!refreshed.ok) {
      clearSessionCookieJar(jar);
      return problem(401, "Session expired. Sign in again.");
    }

    const tokens = parseTokenResponse(await refreshed.json());
    if (!tokens) {
      clearSessionCookieJar(jar);
      return problem(502, "The API returned an invalid session.");
    }
    jar.set(ACCESS_COOKIE, tokens.accessToken, cookieOptions(tokens.accessExpiresAt));
    jar.set(REFRESH_COOKIE, tokens.refreshToken, cookieOptions(tokens.refreshExpiresAt));
    accessToken = tokens.accessToken;
    response = await send(accessToken);
    return response;
  } catch {
    return problem(502, "The EKIPA API is unavailable.");
  }
}

export function noStoreJson(data: unknown, status: number) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

export function setAdminSession(response: NextResponse, value: unknown) {
  const tokens = parseTokenResponse(value);
  if (!tokens) throw new Error("The API returned an invalid session.");
  response.cookies.set(ACCESS_COOKIE, tokens.accessToken, cookieOptions(tokens.accessExpiresAt));
  response.cookies.set(REFRESH_COOKIE, tokens.refreshToken, cookieOptions(tokens.refreshExpiresAt));
}

export async function clearSession() {
  const jar = await cookies();
  clearSessionCookieJar(jar);
}
