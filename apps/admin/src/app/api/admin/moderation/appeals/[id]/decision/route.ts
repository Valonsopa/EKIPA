import { NextRequest } from "next/server";
import { problem } from "@/lib/admin-api";
import { parseAppealDecision, UUID_PATTERN } from "@/lib/moderation";
import { forwardJson, isSameOrigin, readJson } from "@/lib/moderation-routes";

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  if (!isSameOrigin(request)) return problem(403, "Cross-origin request rejected.");
  const { id } = await context.params;
  if (!UUID_PATTERN.test(id)) return problem(400, "Invalid appeal ID.");
  const decision = parseAppealDecision(await readJson(request));
  if (!decision) return problem(400, "Choose uphold or overturn and give a reason.");
  return forwardJson(`/v1/moderation/appeals/${id}/decision`, decision);
}
