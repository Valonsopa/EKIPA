import { forwardToApi, noStoreJson, problem } from "@/lib/admin-api";

/** The signed-in staff member's username and display name, for the admin top bar. Nothing else is passed on. */
export async function GET(): Promise<Response> {
  const upstream = await forwardToApi("/v1/me/profile");
  if (!upstream.ok) return problem(upstream.status, upstream.status === 401 ? "Authentication required" : "Request failed");
  try {
    const body: unknown = await upstream.json();
    if (typeof body !== "object" || body === null || !("username" in body) || typeof body.username !== "string") {
      return problem(502, "The EKIPA API returned an invalid response.");
    }
    const displayName = "displayName" in body && typeof body.displayName === "string" ? body.displayName : null;
    return noStoreJson({ username: body.username, displayName }, 200);
  } catch {
    return problem(502, "The EKIPA API returned an invalid response.");
  }
}
