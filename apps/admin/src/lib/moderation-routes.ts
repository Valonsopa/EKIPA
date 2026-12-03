import { NextRequest } from "next/server";
import { forwardToApi, noStoreJson, problem } from "@/lib/admin-api";

/** Server-side helpers for the moderation route handlers. */

export function isSameOrigin(request: NextRequest): boolean {
  return request.headers.get("origin") === new URL(request.url).origin;
}

export async function readJson(request: NextRequest): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return undefined;
  }
}

/** Passes the API's status and JSON body (including problem codes) through to the browser. */
export async function relay(upstream: Response): Promise<Response> {
  if (upstream.status === 204) return new Response(null, { status: 204 });
  try {
    const body: unknown = await upstream.json();
    return noStoreJson(body, upstream.status);
  } catch {
    return problem(502, "The EKIPA API returned an invalid response.");
  }
}

export async function forwardJson(path: string, payload: unknown): Promise<Response> {
  return relay(await forwardToApi(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  }));
}
