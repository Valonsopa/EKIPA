import { NextRequest } from "next/server";
import { clearSession, forwardToApi, problem } from "@/lib/admin-api";

export async function POST(request: NextRequest) {
  if (request.headers.get("origin") !== new URL(request.url).origin) {
    return problem(403, "Cross-origin request rejected.");
  }
  const response = await forwardToApi("/v1/auth/logout", { method: "POST" });
  await clearSession();
  if (response.status >= 500) {
    return problem(502, "The local session ended, but the API could not confirm server-side revocation.");
  }
  return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}
