import { NextRequest } from "next/server";
import { forwardToApi, noStoreJson, problem } from "@/lib/admin-api";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function GET(request: NextRequest) {
  const userId = request.nextUrl.searchParams.get("userId");
  if (userId && !UUID.test(userId)) return problem(400, "Invalid user ID.");
  const path = userId
    ? `/v1/admin/team-creator-licenses?userId=${encodeURIComponent(userId)}`
    : "/v1/admin/team-creator-licenses";
  const upstream = await forwardToApi(path);
  return relay(upstream);
}

export async function POST(request: NextRequest) {
  if (request.headers.get("origin") !== new URL(request.url).origin) {
    return problem(403, "Cross-origin request rejected.");
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return problem(400, "Invalid request body.");
  }
  if (!isRecord(body)) return problem(400, "Enter a valid user ID, activity, and reason.");
  const userId = body.userId;
  const activitySlug = body.activitySlug;
  const reason = body.reason;
  const requestedExpiry = body.expiresAt;
  if (
    typeof userId !== "string"
    || !UUID.test(userId)
    || typeof activitySlug !== "string"
    || !/^[a-z0-9-]{1,80}$/.test(activitySlug)
    || typeof reason !== "string"
    || reason.trim().length < 5
    || reason.length > 500
    || (requestedExpiry !== undefined && requestedExpiry !== null && requestedExpiry !== "" && typeof requestedExpiry !== "string")
  ) {
    return problem(400, "Enter a valid user ID, activity, and reason.");
  }
  const expiresAt = typeof requestedExpiry === "string" && requestedExpiry
    ? new Date(requestedExpiry)
    : null;
  if (expiresAt && Number.isNaN(expiresAt.getTime())) {
    return problem(400, "Expiry date is invalid.");
  }
  const payload = {
    userId,
    activitySlug,
    expiresAt: expiresAt?.toISOString() ?? null,
    reason: reason.trim(),
  };
  const upstream = await forwardToApi("/v1/admin/team-creator-licenses", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return relay(upstream);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function relay(upstream: Response) {
  if (upstream.status === 204) return new Response(null, { status: 204 });
  return upstream.json()
    .then((body: unknown) => noStoreJson(body, upstream.status))
    .catch(() => problem(502, "The EKIPA API returned an invalid response."));
}
