import { NextRequest } from "next/server";
import { forwardToApi, noStoreJson, problem } from "@/lib/admin-api";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  if (!UUID.test(id)) return problem(400, "Invalid license ID.");
  const upstream = await forwardToApi(`/v1/admin/team-creator-licenses/${id}/events`);
  try {
    const body: unknown = await upstream.json();
    return noStoreJson(body, upstream.status);
  } catch {
    return problem(502, "The EKIPA API returned an invalid response.");
  }
}
