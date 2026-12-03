import { NextRequest } from "next/server";
import { forwardToApi, problem } from "@/lib/admin-api";
import { buildListQuery, type ListFilter, UUID_PATTERN } from "@/lib/operations";
import { forwardJson, isSameOrigin, readJson, relay } from "@/lib/moderation-routes";

/** Route handler factories for the admin panel (T07). The API checks the MODERATOR or SUPER_ADMIN role. */

type IdContext = { params: Promise<{ id: string }> };

/** A list: only known, checked filters are passed on to the API. */
export function listHandler(apiPath: string, filters: readonly ListFilter[]) {
  return async function GET(request: NextRequest): Promise<Response> {
    const query = buildListQuery(request.nextUrl.searchParams, filters);
    if (query === null) return problem(400, "Invalid filter.");
    return relay(await forwardToApi(`${apiPath}${query}`));
  };
}

/** One item by its UUID. */
export function detailHandler(apiPath: string) {
  return async function GET(_request: NextRequest, context: IdContext): Promise<Response> {
    const { id } = await context.params;
    if (!UUID_PATTERN.test(id)) return problem(400, "Invalid ID.");
    return relay(await forwardToApi(`${apiPath}/${id}`));
  };
}

/** A same-origin write on one item. Only a checked, rebuilt payload reaches the API. */
export function actionHandler(
  apiPath: (id: string) => string,
  parse: (body: unknown) => object | null,
  invalidMessage: string,
) {
  return async function POST(request: NextRequest, context: IdContext): Promise<Response> {
    if (!isSameOrigin(request)) return problem(403, "Cross-origin request rejected.");
    const { id } = await context.params;
    if (!UUID_PATTERN.test(id)) return problem(400, "Invalid ID.");
    const payload = parse(await readJson(request));
    if (!payload) return problem(400, invalidMessage);
    return forwardJson(apiPath(id), payload);
  };
}
