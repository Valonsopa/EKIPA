/**
 * @jest-environment jsdom
 */
import { getAdminOperationsCopy } from "@ekipa/i18n";
import { createHarness, type Harness, on } from "@/test-support/page-harness";
import DashboardPage from "../page";

const sq = getAdminOperationsCopy("sq");
const en = getAdminOperationsCopy("en");

const COUNTS = {
  usersTotal: 1204,
  usersNewLast7Days: 87,
  usersSuspended: 3,
  usersMuted: 5,
  pendingAccountDeletions: 2,
  openReports: 11,
  openAppeals: 4,
  openPosts: 230,
  upcomingMatches: 46,
  activeTournaments: 6,
  openDisputes: 1,
  generatedAt: "2026-12-03T10:00:00Z",
};

let page: Harness;

beforeEach(() => {
  page = createHarness();
  page.routes.push(on("GET", "/api/admin/dashboard", { status: 200, body: COUNTS }));
});

afterEach(async () => {
  await page.cleanup();
});

function health(): string {
  return page.container.querySelector('[data-testid="health-status"]')?.textContent ?? "";
}

describe("dashboard page", () => {
  it("shows every count and that the API is up", async () => {
    page.routes.unshift(on("GET", "/api/admin/health", { status: 200, body: { status: "UP" } }));
    await page.render(<DashboardPage />);

    for (const [key, label] of Object.entries(sq.dashboard.counts)) {
      expect(page.text()).toContain(label);
      expect(page.text()).toContain(String(COUNTS[key as keyof typeof COUNTS]));
    }
    expect(health()).toBe(sq.dashboard.healthUp);
    expect(page.container.querySelector(".health-up")).not.toBeNull();
  });

  it("shows DOWN when the health check answers 503, and unreachable when the API does not answer", async () => {
    page.routes.unshift(on("GET", "/api/admin/health", { status: 503, body: { status: "DOWN" } }));
    await page.render(<DashboardPage />);
    expect(health()).toBe(sq.dashboard.healthDown);
    expect(page.text()).not.toContain(sq.apiError);

    page.routes.unshift(on("GET", "/api/admin/health", { status: 502, body: { title: "Request failed", status: 502 } }));
    await page.click(page.button(sq.refresh));
    expect(health()).toBe(sq.dashboard.healthUnreachable);
  });

  it("signs in from the dashboard and then loads it", async () => {
    let signedIn = false;
    page.routes.unshift(
      on("GET", "/api/admin/dashboard", () => (signedIn ? { status: 200, body: COUNTS } : { status: 401, body: {} })),
      on("GET", "/api/admin/health", { status: 200, body: { status: "UP" } }),
      on("POST", "/api/auth/login", () => {
        signedIn = true;
        return { status: 200, body: { authenticated: true } };
      }),
    );
    await page.render(<DashboardPage />);
    expect(page.text()).toContain(sq.signInTitle);
    await page.click(page.button("English"));
    await page.type(en.email, "admin@example.test");
    await page.type(en.password, "a-password");
    await page.submit(en.signIn);

    expect(page.lastCall("POST", "/api/auth/login")?.body).toEqual({ email: "admin@example.test", password: "a-password" });
    expect(page.text()).toContain(en.dashboard.counts.openReports);
    expect(page.text()).toContain("1,204");
    expect(health()).toBe(en.dashboard.healthUp);
  });

  it("tells an account without a staff role that it has no access", async () => {
    page.routes.unshift(on("GET", "/api/admin/dashboard", { status: 403, body: {} }));
    await page.render(<DashboardPage />);
    expect(page.text()).toContain(sq.accessDenied);
    expect(page.text()).not.toContain("1204");
  });

  it("refuses a signed-in player who is not staff at the sign-in form and clears the session", async () => {
    let signedIn = false;
    page.routes.unshift(
      on("GET", "/api/admin/dashboard", () => (signedIn ? { status: 403, body: {} } : { status: 401, body: {} })),
      on("POST", "/api/auth/login", () => {
        signedIn = true;
        return { status: 200, body: { authenticated: true } };
      }),
      on("POST", "/api/auth/logout", { status: 200, body: {} }),
    );
    await page.render(<DashboardPage />);
    await page.click(page.button("English"));
    await page.type(en.email, "player@example.test");
    await page.type(en.password, "a-password");
    await page.submit(en.signIn);

    expect(page.alerts()).toContain(en.accessDenied);
    expect(page.text()).toContain(en.signInTitle);
    expect(page.hasButton(en.signOut)).toBe(false);
    expect(page.lastCall("POST", "/api/auth/logout")).toBeDefined();
    expect(page.text()).not.toContain(en.dashboard.counts.openReports);
  });
});
