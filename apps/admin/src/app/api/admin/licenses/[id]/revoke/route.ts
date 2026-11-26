import { NextRequest } from "next/server";
import { forwardToApi, noStoreJson, problem } from "@/lib/admin-api";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  if (request.headers.get("origin") !== new URL(request.url).origin) {
    return problem(403, "Cross-origin request rejected.");
  }
  const { id } = await context.params;
  if (!UUID.test(id)) return problem(400, "Invalid license ID.");
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return problem(400, "Invalid request body.");
  }
  if (
    !body
    || typeof body !== "object"
    || !("reason" in body)
    || typeof body.reason !== "string"
    || body.reason.trim().length < 5
    || body.reason.length > 500
  ) {
    return problem(400, "Enter a reason of at least five characters.");
  }
  const upstream = await forwardToApi(`/v1/admin/team-creator-licenses/${id}/revoke`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ reason: body.reason.trim() }),
  });
  try {
    const responseBody: unknown = await upstream.json();
    return noStoreJson(responseBody, upstream.status);
  } catch {
    return problem(502, "The EKIPA API returned an invalid response.");
  }
}
