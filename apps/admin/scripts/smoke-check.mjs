import assert from "node:assert/strict";

const baseUrl = process.env.ADMIN_BASE_URL ?? "http://127.0.0.1:3100";

async function request(path, init) {
  const response = await fetch(new URL(path, baseUrl), init);
  return { response, body: await response.text() };
}

async function waitForServer() {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      const { response } = await request("/");
      if (response.ok) return;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`Admin app did not become ready at ${baseUrl}`);
}

await waitForServer();

const checks = [
  {
    name: "unauthenticated license access is rejected",
    path: "/api/admin/licenses",
    init: { method: "GET" },
    status: 401,
  },
  {
    name: "cross-origin license mutation is rejected",
    path: "/api/admin/licenses",
    init: {
      method: "POST",
      headers: { Origin: "https://attacker.example", "Content-Type": "application/json" },
      body: "{}",
    },
    status: 403,
  },
  {
    name: "cross-origin login is rejected",
    path: "/api/auth/login",
    init: {
      method: "POST",
      headers: { Origin: "https://attacker.example", "Content-Type": "application/json" },
      body: "{}",
    },
    status: 403,
  },
  {
    name: "unsupported admin endpoint is unavailable",
    path: "/api/admin/not-an-endpoint",
    init: { method: "GET" },
    status: 404,
  },
  // T07 admin panel: every data route needs a session, and writes must come from the admin site itself.
  ...[
    "/api/admin/dashboard",
    "/api/admin/health",
    "/api/admin/me",
    "/api/admin/users",
    "/api/admin/users/6f1c2b9e-1d2a-4c3b-8e4f-5a6b7c8d9e0f",
    "/api/admin/content/posts",
    "/api/admin/matches",
    "/api/admin/tournaments",
  ].map((path) => ({
    name: `unauthenticated ${path} is rejected`,
    path,
    init: { method: "GET" },
    status: 401,
  })),
  ...[
    "/api/admin/users/6f1c2b9e-1d2a-4c3b-8e4f-5a6b7c8d9e0f/suspend",
    "/api/admin/users/6f1c2b9e-1d2a-4c3b-8e4f-5a6b7c8d9e0f/restore",
    "/api/admin/content/posts/6f1c2b9e-1d2a-4c3b-8e4f-5a6b7c8d9e0f/remove",
    "/api/admin/matches/6f1c2b9e-1d2a-4c3b-8e4f-5a6b7c8d9e0f/cancel",
    "/api/admin/tournaments/6f1c2b9e-1d2a-4c3b-8e4f-5a6b7c8d9e0f/cancel",
  ].map((path) => ({
    name: `cross-origin ${path} is rejected`,
    path,
    init: {
      method: "POST",
      headers: { Origin: "https://attacker.example", "Content-Type": "application/json" },
      body: JSON.stringify({ reason: "Smoke check", durationHours: 1 }),
    },
    status: 403,
  })),
  ...["/dashboard", "/users", "/content", "/matches", "/tournaments", "/moderation"].map((path) => ({
    name: `admin page ${path} is served`,
    path,
    init: { method: "GET" },
    status: 200,
  })),
];

for (const check of checks) {
  const { response, body } = await request(check.path, check.init);
  assert.equal(response.status, check.status, check.name);
  if (check.status === 401) {
    assert.doesNotMatch(body, /accessToken|refreshToken/i, "API tokens must not reach browser responses");
  }
  console.log(`PASS ${check.name}`);
}
