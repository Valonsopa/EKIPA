/**
 * @jest-environment jsdom
 */
import { getAdminOperationsCopy } from "@ekipa/i18n";
import { fill } from "@/components/ui";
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

  it("opens a user and suspends them only after the username is typed back", async () => {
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
    expect(page.text()).toContain(sq.users.suspendConsequence);
    expect(page.hasButton(sq.users.restore)).toBe(false);
    expect(page.dialog()).toBeNull();

    await page.click(page.button(sq.users.suspend));
    const dialog = page.dialog();
    expect(dialog?.getAttribute("aria-modal")).toBe("true");
    expect(dialog?.textContent).toContain(fill(sq.users.suspendConfirmTitle, { name: "@rough_player" }));
    const confirm = page.button(sq.users.suspendConfirm);
    expect(confirm.disabled).toBe(true);

    // A reason that is too short never reaches the server, even with the name typed.
    await page.type(sq.durationHours, "72");
    await page.type(sq.reasonLabel, "no");
    await page.type(fill(sq.shell.confirmType, { name: "@rough_player" }), "@rough_playe");
    expect(page.button(sq.users.suspendConfirm).disabled).toBe(true);
    expect(page.text()).toContain(sq.shell.confirmHint);
    await page.type(fill(sq.shell.confirmType, { name: "@rough_player" }), "@rough_player");
    expect(page.button(sq.users.suspendConfirm).disabled).toBe(false);
    await page.submit(sq.users.suspendConfirm);
    expect(page.alerts()).toContain(sq.reasonRequired);
    expect(page.lastCall("POST", "/api/admin/users")).toBeUndefined();

    await page.type(sq.reasonLabel, "Threats in chat");
    await page.submit(sq.users.suspendConfirm);

    expect(page.lastCall("POST", "/api/admin/users")).toEqual({
      url: `/api/admin/users/${USER_ID}/suspend`,
      method: "POST",
      body: { reason: "Threats in chat", durationHours: 72 },
    });
    expect(page.dialog()).toBeNull();
    expect(page.container.querySelector('[role="status"]')?.textContent).toContain(sq.users.suspended);
    expect(page.container.querySelector('a[href="#audit-history"]')?.textContent).toBe(sq.shell.seeAudit);
    expect(page.text()).toContain(sq.auditAction.SUSPEND);
    expect(page.text()).toContain("Threats in chat");
    // Now suspended: the page offers restore instead of suspend.
    expect(page.hasButton(sq.users.suspend)).toBe(false);
    expect(page.hasButton(sq.users.restore)).toBe(true);
  });

  it("closes the confirmation with Escape or Go back and sends nothing", async () => {
    await page.render(<UsersPage />);
    await page.click(page.button(sq.open));
    await page.click(page.button(sq.users.suspend));
    const dialog = page.dialog();
    if (!dialog) throw new Error("no dialog");
    expect(document.activeElement?.tagName).toBe("INPUT");
    await page.key(dialog, "Escape");
    expect(page.dialog()).toBeNull();

    await page.click(page.button(sq.users.suspend));
    await page.click(page.button(sq.shell.goBack));
    expect(page.dialog()).toBeNull();
    expect(page.lastCall("POST", "/api/admin/users")).toBeUndefined();
  });

  it("links an open user to the team licence form", async () => {
    await page.render(<UsersPage />);
    await page.click(page.button(sq.open));
    const link = Array.from(page.container.querySelectorAll("a")).find((node) => node.textContent === sq.users.grantLicense);
    expect(link?.getAttribute("href")).toBe(`/?user=${USER_ID}`);
  });

  it("shows an empty state, and a filtered empty state that clears the filters", async () => {
    page.routes.unshift(onPath("GET", "/api/admin/users", { status: 200, body: [] }));
    await page.render(<UsersPage />);
    expect(page.text()).toContain(sq.shell.emptyAllTitle);
    expect(page.container.querySelector("table")).toBeNull();

    await page.type(sq.search, "nobody");
    await page.submit(sq.apply);
    expect(page.text()).toContain(sq.shell.emptyTitle);
    await page.click(page.button(sq.shell.clearFilters));
    expect(page.lastCall("GET", "/api/admin/users")?.url).toBe("/api/admin/users");
    expect((page.field(sq.search) as HTMLInputElement).value).toBe("");
  });

  it("shows a translated error with a retry when the list does not load, never the server text", async () => {
    let attempts = 0;
    page.routes.unshift(onPath("GET", "/api/admin/users", () => {
      attempts += 1;
      return attempts === 1
        ? { status: 502, body: { status: 502, detail: "upstream connect error" } }
        : { status: 200, body: [user()] };
    }));
    await page.render(<UsersPage />);

    expect(page.text()).toContain(sq.shell.loadErrorTitle);
    expect(page.alerts().join(" ")).toContain(sq.apiError);
    expect(page.text()).not.toContain("upstream connect error");
    expect(page.text()).not.toContain("502");

    await page.click(page.button(sq.shell.tryAgain));
    expect(page.text()).toContain("@rough_player");
    expect(page.text()).not.toContain(sq.shell.loadErrorTitle);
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
    await page.click(page.button("English"));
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
    await page.click(page.button(sq.users.suspend));
    await page.type(sq.durationHours, "24");
    await page.type(sq.reasonLabel, "Abusive behaviour");
    await page.type(fill(sq.shell.confirmType, { name: "@rough_player" }), "@rough_player");
    await page.submit(sq.users.suspendConfirm);

    // The refusal is shown inside the dialog, which stays open with what was typed.
    expect(page.dialog()?.textContent).toContain(sq.actionForbidden);
    expect((page.field(sq.reasonLabel) as HTMLTextAreaElement).value).toBe("Abusive behaviour");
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
