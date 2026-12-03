import { NextRequest } from "next/server";
import { forwardToApi, problem } from "@/lib/admin-api";
import { UUID_PATTERN } from "@/lib/moderation";
import { relay } from "@/lib/moderation-routes";

export async function GET(_request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!UUID_PATTERN.test(id)) return problem(400, "Invalid report ID.");
  return relay(await forwardToApi(`/v1/moderation/reports/${id}`));
}
