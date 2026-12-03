import { forwardToApi } from "@/lib/admin-api";
import { relay } from "@/lib/moderation-routes";

/** The API's health (UP, or DOWN with status 503), for signed-in staff on the dashboard. */
export async function GET(): Promise<Response> {
  return relay(await forwardToApi("/actuator/health"));
}
