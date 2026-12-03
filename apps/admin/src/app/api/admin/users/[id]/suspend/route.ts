import { parseSuspension } from "@/lib/operations";
import { actionHandler } from "@/lib/operations-routes";

export const POST = actionHandler(
  (id) => `/v1/admin/users/${id}/suspend`,
  parseSuspension,
  "Give a reason and a duration from 1 to 8760 hours.",
);
