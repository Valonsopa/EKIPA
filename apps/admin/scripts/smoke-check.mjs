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
    path: "/api/admin/users",
    init: { method: "GET" },
    status: 404,
  },
];

for (const check of checks) {
  const { response, body } = await request(check.path, check.init);
  assert.equal(response.status, check.status, check.name);
  if (check.status === 401) {
    assert.doesNotMatch(body, /accessToken|refreshToken/i, "API tokens must not reach browser responses");
  }
  console.log(`PASS ${check.name}`);
}
