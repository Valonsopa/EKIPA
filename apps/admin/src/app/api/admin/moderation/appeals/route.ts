import { NextRequest } from "next/server";
import { forwardToApi, problem } from "@/lib/admin-api";
import { parseAppealStatus } from "@/lib/moderation";
import { relay } from "@/lib/moderation-routes";

export async function GET(request: NextRequest) {
  const status = parseAppealStatus(request.nextUrl.searchParams.get("status"));
  if (status === "invalid") return problem(400, "Invalid appeal status.");
  const path = status ? `/v1/moderation/appeals?status=${status}` : "/v1/moderation/appeals";
  return relay(await forwardToApi(path));
}
