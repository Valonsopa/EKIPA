import { NextRequest } from "next/server";
import { forwardToApi, problem } from "@/lib/admin-api";
import { parseReportStatus } from "@/lib/moderation";
import { relay } from "@/lib/moderation-routes";

/** The moderation queue. The API checks the MODERATOR or SUPER_ADMIN role. */
export async function GET(request: NextRequest) {
  const status = parseReportStatus(request.nextUrl.searchParams.get("status"));
  if (status === "invalid") return problem(400, "Invalid report status.");
  const path = status ? `/v1/moderation/reports?status=${status}` : "/v1/moderation/reports";
  return relay(await forwardToApi(path));
}
