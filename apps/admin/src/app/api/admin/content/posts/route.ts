import { LIST_FILTERS } from "@/lib/operations";
import { listHandler } from "@/lib/operations-routes";

export const GET = listHandler("/v1/admin/content/posts", LIST_FILTERS.posts);
