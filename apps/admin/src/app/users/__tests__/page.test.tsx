/**
 * @jest-environment jsdom
 */
import { getAdminOperationsCopy } from "@ekipa/i18n";
import { auditEntry, createHarness, type Harness, on, onPath } from "@/test-support/page-harness";
import UsersPage from "../page";

const sq = getAdminOperationsCopy("sq");
const en = getAdminOperationsCopy("en");
const USER_ID = "11111111-1111-4111-8111-111111111111";

function user(overrides: Record<string, unknown> = {}) {
  return {
    id: USER_ID,
    username: "rough_player",
    displayName: "Rough Player",
    email: null,
    emailVerified: true,
    roles: [],
    status: "ACTIVE",
    mutedUntil: null,
    suspendedUntil: null,
    openReports: 2,
    createdAt: "2026-11-01T10:00:00Z",
    deletedAt: null,
    ...overrides,
  };
}

function detail(userOverrides: Record<string, unknown> = {}, history: unknown[] = []) {
  return {
    user: user(userOverrides),
    city: "Tetovë",
    locale: "sq",
    activities: ["football", "padel"],
    deletionScheduledFor: null,
    matchesOrganised: 3,
    teamsOwned: 1,
    reportsFiled: 0,
    history,
  };
}

let page: Harness;

beforeEach(() => {
  page = createHarness();
  page.routes.push(
    onPath("GET", "/api/admin/users", { status: 200, body: [user(), user({ id: "22222222-2222-4222-8222-222222222222", username: "mod_ana", roles: ["MODERATOR"] })] }),
    on("GET", `/api/admin/users/${USER_ID}`, { status: 200, body: detail() }),
  );
});

afterEach(async () => {
  await page.cleanup();
});

describe("users page", () => {
  it("lists users with their status and roles, and links to every admin page", async () => {
    await page.render(<UsersPage />);

    expect(page.text()).toContain("rough_player");
    expect(page.text()).toContain(sq.users.statuses.ACTIVE);
    expect(page.text()).toContain(sq.users.roleNames.MODERATOR);
    const links = Array.from(page.container.querySelectorAll("nav a")).map((link) => link.getAttribute("href"));
    expect(links).toEqual(["/dashboard", "/users", "/content", "/matches", "/tournaments", "/moderation", "/"]);
    expect(page.container.querySelector('a[aria-current="page"]')?.getAttribute("href")).toBe("/users");
  });

  it("searches and filters through the route handler", async () => {
    await page.render(<UsersPage />);

    await page.type(sq.search, "rough");
    await page.type(sq.statusFilter, "SUSPENDED");
    await page.type(sq.users.roleFilter, "MODERATOR");
    await page.submit(sq.apply);

    expect(page.lastCall("GET", "/api/admin/users")?.url)
      .toBe("/api/admin/users?q=rough&status=SUSPENDED&role=MODERATOR");
  });

  it("opens a user and suspends them with a reason and a duration", async () => {
    page.routes.unshift(on("POST", `/api/admin/users/${USER_ID}/suspend`, {
      status: 200,
      body: detail({ status: "SUSPENDED", suspendedUntil: "2026-12-06T10:00:00Z" },
        [auditEntry({ source: "MODERATION", action: "SUSPEND", reason: "Threats in chat",
          sanctionEndsAt: "2026-12-06T10:00:00Z" })]),
    }));
    await page.render(<UsersPage />);
    await page.click(page.button(sq.open));

    expect(page.text()).toContain("Tetovë");
    expect(page.text()).toContain("football, padel");
    expect(page.text()).toContain(sq.users.emailHidden);
    expect(page.text()).toContain(sq.noHistory);
    expect(page.hasButton(sq.users.restore)).toBe(false);

    // A reason that is too short never reaches the server.
    await page.type(sq.durationHours, "72");
    await page.type(sq.reasonLabel, "no");
    await page.submit(sq.users.suspend);
    expect(page.text()).toContain(sq.reasonRequired);
    expect(page.lastCall("POST", "/api/admin/users")).toBeUndefined();

    await page.type(sq.reasonLabel, "Threats in chat");
    await page.submit(sq.users.suspend);

    expect(page.lastCall("POST", "/api/admin/users")).toEqual({
      url: `/api/admin/users/${USER_ID}/suspend`,
      method: "POST",
      body: { reason: "Threats in chat", durationHours: 72 },
    });
    expect(page.text()).toContain(sq.users.suspended);
    expect(page.text()).toContain(sq.auditAction.SUSPEND);
    expect(page.text()).toContain("Threats in chat");
    // Now suspended: the page offers restore instead of suspend.
    expect(page.hasButton(sq.users.suspend)).toBe(false);
    expect(page.hasButton(sq.users.restore)).toBe(true);
  });

  it("restores a suspended user and reports a conflict in the person's language", async () => {
    let restores = 0;
    page.routes.unshift(
      on("GET", `/api/admin/users/${USER_ID}`, { status: 200, body: detail({ status: "SUSPENDED", suspendedUntil: "2026-12-06T10:00:00Z" }) }),
      on("POST", `/api/admin/users/${USER_ID}/restore`, () => {
        restores += 1;
        return restores === 1
          ? { status: 200, body: detail({}, [auditEntry()]) }
          : { status: 409, body: { status: 409 } };
      }),
    );
    await page.render(<UsersPage />);
    await page.click(page.button(sq.open));
    await page.type(sq.reasonLabel, "Appeal accepted by phone");
    await page.submit(sq.users.restore);

    expect(page.lastCall("POST", "/api/admin/users")?.body).toEqual({ reason: "Appeal accepted by phone" });
    expect(page.text()).toContain(sq.users.restored);
    expect(page.text()).toContain(sq.auditAction.USER_RESTORED);

    // Switch to English and hit a conflict (someone else restored them first).
    await page.click(page.button("EN"));
    page.routes.unshift(on("GET", `/api/admin/users/${USER_ID}`, { status: 200, body: detail({ status: "SUSPENDED", suspendedUntil: "2026-12-06T10:00:00Z" }) }));
    await page.click(page.button(en.open));
    await page.type(en.reasonLabel, "Lift the suspension as well");
    await page.submit(en.users.restore);
    expect(page.text()).toContain(en.conflict);
  });

  it("explains a refused action on a staff account", async () => {
    page.routes.unshift(on("POST", `/api/admin/users/${USER_ID}/suspend`, { status: 403, body: { status: 403 } }));
    await page.render(<UsersPage />);
    await page.click(page.button(sq.open));
    await page.type(sq.durationHours, "24");
    await page.type(sq.reasonLabel, "Abusive behaviour");
    await page.submit(sq.users.suspend);

    expect(page.text()).toContain(sq.actionForbidden);
  });

  it("asks a signed-out visitor to sign in and shows no data to an account without a staff role", async () => {
    page.routes.unshift(onPath("GET", "/api/admin/users", { status: 401, body: { status: 401 } }));
    await page.render(<UsersPage />);
    expect(page.text()).toContain(sq.signInTitle);
    expect(page.text()).not.toContain("rough_player");
    await page.cleanup();

    page = createHarness();
    page.routes.push(onPath("GET", "/api/admin/users", { status: 403, body: { status: 403 } }));
    await page.render(<UsersPage />);
    expect(page.text()).toContain(sq.accessDenied);
    expect(page.text()).not.toContain("rough_player");
  });
});
