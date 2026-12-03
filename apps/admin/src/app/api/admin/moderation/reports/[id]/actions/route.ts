import { NextRequest } from "next/server";
import { problem } from "@/lib/admin-api";
import { parseDecision, UUID_PATTERN } from "@/lib/moderation";
import { forwardJson, isSameOrigin, readJson } from "@/lib/moderation-routes";

/** Warn, mute, suspend or dismiss. Only a checked, rebuilt payload reaches the API. */
export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  if (!isSameOrigin(request)) return problem(403, "Cross-origin request rejected.");
  const { id } = await context.params;
  if (!UUID_PATTERN.test(id)) return problem(400, "Invalid report ID.");
  const decision = parseDecision(await readJson(request));
  if (!decision) return problem(400, "Choose an action, give a reason and, for a mute or suspension, a duration.");
  return forwardJson(`/v1/moderation/reports/${id}/actions`, decision);
}
