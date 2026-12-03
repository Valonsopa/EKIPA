import { parseReason } from "@/lib/operations";
import { actionHandler } from "@/lib/operations-routes";

export const POST = actionHandler((id) => `/v1/admin/content/posts/${id}/remove`, parseReason, "Give a reason.");
