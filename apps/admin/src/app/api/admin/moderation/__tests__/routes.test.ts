import { NextRequest } from "next/server";
import { forwardToApi } from "@/lib/admin-api";
import { GET as listReports } from "../reports/route";
import { GET as getReport } from "../reports/[id]/route";
import { POST as startReview } from "../reports/[id]/review/route";
import { POST as decide } from "../reports/[id]/actions/route";
import { GET as listAppeals } from "../appeals/route";
import { POST as decideAppeal } from "../appeals/[id]/decision/route";

jest.mock("next/headers", () => ({ cookies: jest.fn() }));
jest.mock("@/lib/admin-api", () => {
  const actual = jest.requireActual("@/lib/admin-api");
  return { ...actual, forwardToApi: jest.fn() };
});

const forward = forwardToApi as jest.MockedFunction<typeof forwardToApi>;
const ORIGIN = "http://admin.test";
const REPORT_ID = "6f1c2b9e-1d2a-4c3b-8e4f-5a6b7c8d9e0f";

function request(path: string, init: { method?: string; body?: unknown; origin?: string | null } = {}) {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (init.origin !== null) headers.origin = init.origin ?? ORIGIN;
  return new NextRequest(`${ORIGIN}${path}`, {
    method: init.method ?? "GET",
    headers,
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
}

function params(id: string) {
  return { params: Promise.resolve({ id }) };
}

function apiAnswer(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function forwardedBody(call = 0): unknown {
  const init = forward.mock.calls[call][1];
  return JSON.parse(String(init?.body));
}

describe("moderation route handlers", () => {
  beforeEach(() => forward.mockReset());

  it("lists the queue, passing only a known status filter to the API", async () => {
    forward.mockImplementation(async () => apiAnswer([{ id: REPORT_ID }]));

    const all = await listReports(request("/api/admin/moderation/reports"));
    expect(all.status).toBe(200);
    expect(await all.json()).toEqual([{ id: REPORT_ID }]);
    expect(forward).toHaveBeenLastCalledWith("/v1/moderation/reports");

    await listReports(request("/api/admin/moderation/reports?status=DISMISSED"));
    expect(forward).toHaveBeenLastCalledWith("/v1/moderation/reports?status=DISMISSED");

    const invalid = await listReports(request("/api/admin/moderation/reports?status=ALL%26role=x"));
    expect(invalid.status).toBe(400);
    expect(forward).toHaveBeenCalledTimes(2);
  });

  it("passes the API's 401 and 403 answers through, so the page can ask to sign in or deny access", async () => {
    forward.mockResolvedValueOnce(apiAnswer({ status: 403, detail: "Moderator role required" }, 403));
    expect((await listReports(request("/api/admin/moderation/reports"))).status).toBe(403);
    forward.mockResolvedValueOnce(apiAnswer({ status: 401 }, 401));
    expect((await listAppeals(request("/api/admin/moderation/appeals"))).status).toBe(401);
  });

  it("reads one report and starts its review, refusing bad IDs and cross-site posts", async () => {
    forward.mockImplementation(async () => apiAnswer({ id: REPORT_ID, status: "UNDER_REVIEW" }));

    expect((await getReport(request(`/api/admin/moderation/reports/${REPORT_ID}`), params(REPORT_ID))).status)
      .toBe(200);
    expect(forward).toHaveBeenLastCalledWith(`/v1/moderation/reports/${REPORT_ID}`);
    expect((await getReport(request("/api/admin/moderation/reports/x"), params("../admin"))).status).toBe(400);

    const review = await startReview(
      request(`/api/admin/moderation/reports/${REPORT_ID}/review`, { method: "POST" }), params(REPORT_ID));
    expect(review.status).toBe(200);
    expect(forward).toHaveBeenLastCalledWith(`/v1/moderation/reports/${REPORT_ID}/review`, { method: "POST" });

    const crossSite = await startReview(
      request(`/api/admin/moderation/reports/${REPORT_ID}/review`, { method: "POST", origin: "https://evil.test" }),
      params(REPORT_ID));
    expect(crossSite.status).toBe(403);
    expect(forward).toHaveBeenCalledTimes(2);
  });

  it("forwards a checked decision and rejects incomplete ones before they reach the API", async () => {
    forward.mockImplementation(async () => apiAnswer({ id: "a1", action: "SUSPEND" }));
    const path = `/api/admin/moderation/reports/${REPORT_ID}/actions`;

    const suspended = await decide(request(path, {
      method: "POST",
      body: { action: "SUSPEND", reason: "  Threats in chat  ", durationHours: "72", role: "SUPER_ADMIN" },
    }), params(REPORT_ID));
    expect(suspended.status).toBe(200);
    expect(forward).toHaveBeenLastCalledWith(`/v1/moderation/reports/${REPORT_ID}/actions`, expect.objectContaining({
      method: "POST",
    }));
    // Only the known fields, trimmed and typed, reach the API.
    expect(forwardedBody()).toEqual({ action: "SUSPEND", reason: "Threats in chat", durationHours: 72 });

    await decide(request(path, { method: "POST", body: { action: "DISMISS", reason: "No rule broken" } }),
      params(REPORT_ID));
    expect(forwardedBody(1)).toEqual({ action: "DISMISS", reason: "No rule broken", durationHours: null });

    const refused = [
      { action: "BAN", reason: "Not an action" },
      { action: "WARN", reason: "ok" },
      { action: "MUTE", reason: "Spamming posts" },
      { action: "MUTE", reason: "Spamming posts", durationHours: 0 },
      { action: "SUSPEND", reason: "Spamming posts", durationHours: 8761 },
      { action: "SUSPEND", reason: "Spamming posts", durationHours: 1.5 },
      { action: "WARN", reason: "Be friendly please", durationHours: 24 },
      "not an object",
    ];
    for (const body of refused) {
      const response = await decide(request(path, { method: "POST", body }), params(REPORT_ID));
      expect([body, response.status]).toEqual([body, 400]);
    }
    const crossSite = await decide(request(path, {
      method: "POST", origin: null, body: { action: "WARN", reason: "Be friendly please" },
    }), params(REPORT_ID));
    expect(crossSite.status).toBe(403);
    expect(forward).toHaveBeenCalledTimes(2);
  });

  it("relays the API's error code, for example a report that was already decided", async () => {
    forward.mockImplementation(async () => apiAnswer({ status: 409, code: "REPORT_ALREADY_CLOSED" }, 409));

    const response = await decide(request(`/api/admin/moderation/reports/${REPORT_ID}/actions`, {
      method: "POST", body: { action: "WARN", reason: "Be friendly please" },
    }), params(REPORT_ID));

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ status: 409, code: "REPORT_ALREADY_CLOSED" });
  });

  it("lists appeals and forwards a checked appeal decision", async () => {
    forward.mockImplementation(async () => apiAnswer([]));
    await listAppeals(request("/api/admin/moderation/appeals?status=UPHELD"));
    expect(forward).toHaveBeenLastCalledWith("/v1/moderation/appeals?status=UPHELD");
    expect((await listAppeals(request("/api/admin/moderation/appeals?status=nope"))).status).toBe(400);

    forward.mockImplementation(async () => apiAnswer({ id: REPORT_ID, status: "OVERTURNED" }));
    const path = `/api/admin/moderation/appeals/${REPORT_ID}/decision`;
    const decided = await decideAppeal(request(path, {
      method: "POST", body: { outcome: "OVERTURNED", reason: " Shared account " },
    }), params(REPORT_ID));
    expect(decided.status).toBe(200);
    expect(forward).toHaveBeenLastCalledWith(`/v1/moderation/appeals/${REPORT_ID}/decision`,
      expect.objectContaining({ method: "POST" }));
    expect(forwardedBody(1)).toEqual({ outcome: "OVERTURNED", reason: "Shared account" });

    for (const body of [{ outcome: "MAYBE", reason: "Shared account" }, { outcome: "UPHELD", reason: "no" }]) {
      expect((await decideAppeal(request(path, { method: "POST", body }), params(REPORT_ID))).status).toBe(400);
    }
    expect((await decideAppeal(request(path, { method: "POST", body: { outcome: "UPHELD", reason: "Fine" } }),
      params("not-a-uuid"))).status).toBe(400);
    expect(forward).toHaveBeenCalledTimes(2);
  });
});
