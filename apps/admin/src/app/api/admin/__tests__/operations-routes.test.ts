import { NextRequest } from "next/server";
import { forwardToApi } from "@/lib/admin-api";
import { GET as dashboard } from "../dashboard/route";
import { GET as health } from "../health/route";
import { GET as me } from "../me/route";
import { GET as listUsers } from "../users/route";
import { GET as getUser } from "../users/[id]/route";
import { POST as suspendUser } from "../users/[id]/suspend/route";
import { POST as restoreUser } from "../users/[id]/restore/route";
import { GET as listPosts } from "../content/posts/route";
import { GET as getPost } from "../content/posts/[id]/route";
import { POST as removePost } from "../content/posts/[id]/remove/route";
import { GET as listMatches } from "../matches/route";
import { GET as getMatch } from "../matches/[id]/route";
import { POST as cancelMatch } from "../matches/[id]/cancel/route";
import { GET as listTournaments } from "../tournaments/route";
import { GET as getTournament } from "../tournaments/[id]/route";
import { POST as cancelTournament } from "../tournaments/[id]/cancel/route";

jest.mock("next/headers", () => ({ cookies: jest.fn() }));
jest.mock("@/lib/admin-api", () => {
  const actual = jest.requireActual("@/lib/admin-api");
  return { ...actual, forwardToApi: jest.fn() };
});

const forward = forwardToApi as jest.MockedFunction<typeof forwardToApi>;
const ORIGIN = "http://admin.test";
const ID = "6f1c2b9e-1d2a-4c3b-8e4f-5a6b7c8d9e0f";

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

describe("admin operations route handlers", () => {
  beforeEach(() => {
    forward.mockReset();
    forward.mockImplementation(async () => apiAnswer({ ok: true }));
  });

  it("gives the top bar only the signed-in username and display name", async () => {
    forward.mockImplementationOnce(async () => apiAnswer({ id: ID, username: "admin_ana", displayName: "Ana", city: "Shkup" }));
    const answer = await me();
    expect(forward).toHaveBeenLastCalledWith("/v1/me/profile");
    expect(await answer.json()).toEqual({ username: "admin_ana", displayName: "Ana" });

    forward.mockImplementationOnce(async () => apiAnswer({ status: 401 }, 401));
    expect((await me()).status).toBe(401);
  });

  it("passes the dashboard through, and the health check including a 503 DOWN answer", async () => {
    const counts = await dashboard();
    expect(counts.status).toBe(200);
    expect(forward).toHaveBeenLastCalledWith("/v1/admin/dashboard");

    forward.mockImplementationOnce(async () => apiAnswer({ status: "DOWN" }, 503));
    const down = await health();
    expect(down.status).toBe(503);
    expect(await down.json()).toEqual({ status: "DOWN" });
    expect(forward).toHaveBeenLastCalledWith("/actuator/health");
    expect(down.headers.get("Cache-Control")).toBe("no-store");
  });

  it("passes only known, valid list filters to the API", async () => {
    await listUsers(request("/api/admin/users?q=%20ana%20&status=SUSPENDED&role=MODERATOR&limit=50&offset=100"));
    expect(forward).toHaveBeenLastCalledWith("/v1/admin/users?q=ana&status=SUSPENDED&role=MODERATOR&limit=50&offset=100");
    await listUsers(request("/api/admin/users?q=&status="));
    expect(forward).toHaveBeenLastCalledWith("/v1/admin/users");
    await listPosts(request("/api/admin/content/posts?status=REMOVED&activity=counter-strike-2"));
    expect(forward).toHaveBeenLastCalledWith("/v1/admin/content/posts?status=REMOVED&activity=counter-strike-2");
    await listMatches(request("/api/admin/matches?status=CANCELLED&q=five%26status%3DOPEN"));
    expect(forward).toHaveBeenLastCalledWith("/v1/admin/matches?status=CANCELLED&q=five%26status%3DOPEN");
    await listTournaments(request("/api/admin/tournaments?status=CANCELLED"));
    expect(forward).toHaveBeenLastCalledWith("/v1/admin/tournaments?status=CANCELLED");
    const calls = forward.mock.calls.length;

    for (const refused of [
      listUsers(request("/api/admin/users?status=ALL")),
      listUsers(request("/api/admin/users?role=OWNER")),
      listUsers(request("/api/admin/users?admin=true")),
      listUsers(request("/api/admin/users?q=a&q=b")),
      listUsers(request(`/api/admin/users?q=${"x".repeat(101)}`)),
      listUsers(request("/api/admin/users?limit=-1")),
      listPosts(request("/api/admin/content/posts?activity=../../v1")),
      listPosts(request("/api/admin/content/posts?status=DELETED")),
      listMatches(request("/api/admin/matches?status=FINISHED")),
      listTournaments(request("/api/admin/tournaments?status=ARCHIVED")),
    ]) {
      expect((await refused).status).toBe(400);
    }
    expect(forward).toHaveBeenCalledTimes(calls);
  });

  it("only looks up well-formed IDs", async () => {
    await getUser(request(`/api/admin/users/${ID}`), params(ID));
    expect(forward).toHaveBeenLastCalledWith(`/v1/admin/users/${ID}`);
    await getPost(request(`/api/admin/content/posts/${ID}`), params(ID));
    expect(forward).toHaveBeenLastCalledWith(`/v1/admin/content/posts/${ID}`);
    await getMatch(request(`/api/admin/matches/${ID}`), params(ID));
    expect(forward).toHaveBeenLastCalledWith(`/v1/admin/matches/${ID}`);
    await getTournament(request(`/api/admin/tournaments/${ID}`), params(ID));
    expect(forward).toHaveBeenLastCalledWith(`/v1/admin/tournaments/${ID}`);

    const invalid = await getUser(request("/api/admin/users/x"), params("../../v1/admin/dashboard"));
    expect(invalid.status).toBe(400);
    expect(forward).toHaveBeenCalledTimes(4);
  });

  it("forwards checked, rebuilt payloads for every write and passes the API's answer through", async () => {
    forward.mockImplementation(async () => apiAnswer({ id: ID }, 200));
    const cases: [typeof suspendUser, string, unknown, string, unknown][] = [
      [suspendUser, "users", { reason: "  Threats in chat  ", durationHours: "72", extra: "dropped" },
        `/v1/admin/users/${ID}/suspend`, { reason: "Threats in chat", durationHours: 72 }],
      [restoreUser, "users", { reason: "Appeal accepted", status: "ACTIVE" },
        `/v1/admin/users/${ID}/restore`, { reason: "Appeal accepted" }],
      [removePost, "content/posts", { reason: "Advertising" }, `/v1/admin/content/posts/${ID}/remove`,
        { reason: "Advertising" }],
      [cancelMatch, "matches", { reason: "Venue closed" }, `/v1/admin/matches/${ID}/cancel`, { reason: "Venue closed" }],
      [cancelTournament, "tournaments", { reason: "Organiser fraud" }, `/v1/admin/tournaments/${ID}/cancel`,
        { reason: "Organiser fraud" }],
    ];
    for (const [handler, path, body, apiPath, forwarded] of cases) {
      const response = await handler(request(`/api/admin/${path}/${ID}/x`, { method: "POST", body }), params(ID));
      expect(response.status).toBe(200);
      const [calledPath, init] = forward.mock.calls[forward.mock.calls.length - 1];
      expect(calledPath).toBe(apiPath);
      expect(init?.method).toBe("POST");
      expect(JSON.parse(String(init?.body))).toEqual(forwarded);
    }

    forward.mockImplementationOnce(async () => apiAnswer({ status: 409 }, 409));
    const conflict = await cancelMatch(request(`/api/admin/matches/${ID}/cancel`, { method: "POST",
      body: { reason: "Venue closed" } }), params(ID));
    expect(conflict.status).toBe(409);
  });

  it("refuses cross-origin writes, bad IDs and invalid payloads before calling the API", async () => {
    const refused = [
      await suspendUser(request(`/api/admin/users/${ID}/suspend`, { method: "POST", origin: "https://evil.example",
        body: { reason: "Threats in chat", durationHours: 24 } }), params(ID)),
      await suspendUser(request(`/api/admin/users/${ID}/suspend`, { method: "POST", origin: null,
        body: { reason: "Threats in chat", durationHours: 24 } }), params(ID)),
      await suspendUser(request("/api/admin/users/x/suspend", { method: "POST",
        body: { reason: "Threats in chat", durationHours: 24 } }), params("x")),
      await suspendUser(request(`/api/admin/users/${ID}/suspend`, { method: "POST",
        body: { reason: "Threats in chat" } }), params(ID)),
      await suspendUser(request(`/api/admin/users/${ID}/suspend`, { method: "POST",
        body: { reason: "Threats in chat", durationHours: 8761 } }), params(ID)),
      await suspendUser(request(`/api/admin/users/${ID}/suspend`, { method: "POST",
        body: { reason: "Threats in chat", durationHours: 1.5 } }), params(ID)),
      await restoreUser(request(`/api/admin/users/${ID}/restore`, { method: "POST", body: { reason: "   ok   " } }),
        params(ID)),
      await removePost(request(`/api/admin/content/posts/${ID}/remove`, { method: "POST", body: ["reason"] }),
        params(ID)),
      await cancelTournament(request(`/api/admin/tournaments/${ID}/cancel`, { method: "POST",
        body: { reason: "x".repeat(501) } }), params(ID)),
    ];
    expect(refused.map((response) => response.status)).toEqual([403, 403, 400, 400, 400, 400, 400, 400, 400]);
    expect(forward).not.toHaveBeenCalled();
  });
});
