import { forwardToApi } from "@/lib/admin-api";
import { relay } from "@/lib/moderation-routes";

/** Counts for the dashboard. The API checks the MODERATOR or SUPER_ADMIN role. */
export async function GET(): Promise<Response> {
  return relay(await forwardToApi("/v1/admin/dashboard"));
}
