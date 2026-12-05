/**
 * @jest-environment jsdom
 */
import { getAdminOperationsCopy } from "@ekipa/i18n";
import { fill } from "@/components/ui";
import { createHarness, type Harness, on, onPath } from "@/test-support/page-harness";
import LicensesPage from "../page";

const sq = getAdminOperationsCopy("sq");
const en = getAdminOperationsCopy("en");
const USER_ID = "11111111-1111-4111-8111-111111111111";
const LICENSE_ID = "55555555-5555-4555-8555-555555555555";

function license(overrides: Record<string, unknown> = {}) {
  return {
    id: LICENSE_ID,
    userId: USER_ID,
    username: "driton",
    activitySlug: "football",
    grantedBy: "44444444-4444-4444-8444-444444444444",
    grantedAt: "2026-11-20T10:00:00Z",
    expiresAt: null,
    revokedAt: null,
    ...overrides,
  };
}

function summary(overrides: Record<string, unknown> = {}) {
  return {
    id: USER_ID,
    username: "driton",
    displayName: "Driton K.",
    email: null,
    emailVerified: true,
    roles: [],
    status: "ACTIVE",
    mutedUntil: null,
    suspendedUntil: null,
    openReports: 0,
    createdAt: "2026-11-01T10:00:00Z",
    deletedAt: null,
    ...overrides,
  };
}

let page: Harness;

beforeEach(() => {
  window.history.replaceState(null, "", "/");
  page = createHarness();
});

afterEach(async () => {
  await page.cleanup();
});

describe("team licence page", () => {
  it("grants a licence: find the person by @username, choose the sport, give a reason", async () => {
    let granted = false;
    page.routes.push(
      onPath("GET", "/api/admin/licenses", () => ({ status: 200, body: granted ? [license()] : [] })),
      onPath("GET", "/api/admin/users", { status: 200, body: [summary()] }),
      onPath("POST", "/api/admin/licenses", () => {
        granted = true;
        return { status: 201, body: license() };
      }),
    );
    await page.render(<LicensesPage />);
    expect(page.text()).toContain(sq.licenses.title);
    expect(page.text()).toContain(sq.licenses.emptyTitle);

    // Nothing is sent without a person, a sport and a reason.
    await page.submit(sq.licenses.grant);
    expect(page.alerts()).toEqual(expect.arrayContaining([
      sq.licenses.personRequired, sq.licenses.activityRequired, sq.reasonRequired,
    ]));
    expect(page.lastCall("POST", "/api/admin/licenses")).toBeUndefined();

    await page.type(sq.licenses.findLabel, "@driton");
    await page.submit(sq.licenses.find);
    expect(page.lastCall("GET", "/api/admin/users")?.url).toBe("/api/admin/users?q=driton");
    const choice = page.container.querySelector<HTMLInputElement>('input[type="radio"]');
    if (!choice) throw new Error("no choice");
    await page.click(choice);
    expect(page.text()).toContain(fill(sq.licenses.chosen, { name: "@driton" }));

    await page.type(sq.licenses.activity, "football");
    await page.type(sq.licenses.expiresAt, "2027-06-30");
    await page.type(sq.licenses.reason, "Club captain, confirmed by phone");
    expect(page.text()).toContain(fill(sq.licenses.summary, { name: "@driton", activity: sq.licenses.activityNames.football }));
    await page.submit(sq.licenses.grant);

    expect(page.lastCall("POST", "/api/admin/licenses")).toEqual({
      url: "/api/admin/licenses",
      method: "POST",
      body: {
        userId: USER_ID,
        activitySlug: "football",
        expiresAt: "2027-06-30T23:59:59Z",
        reason: "Club captain, confirmed by phone",
      },
    });
    expect(page.container.querySelector('[role="status"]')?.textContent)
      .toContain(fill(sq.licenses.granted, { name: "@driton", activity: sq.licenses.activityNames.football }));
    expect(page.text()).toContain(sq.licenses.statuses.ACTIVE);
  });

  it("opens with the person chosen when coming from a user's page", async () => {
    window.history.replaceState(null, "", `/?user=${USER_ID}`);
    page.routes.push(
      onPath("GET", "/api/admin/licenses", { status: 200, body: [] }),
      on("GET", `/api/admin/users/${USER_ID}`, { status: 200, body: {
        user: summary(), city: null, locale: "sq", activities: ["football"], deletionScheduledFor: null,
        matchesOrganised: 0, teamsOwned: 0, reportsFiled: 0, history: [],
      } }),
    );
    await page.render(<LicensesPage />);
    expect(page.text()).toContain(fill(sq.licenses.chosen, { name: "@driton" }));
  });

  it("explains an existing active licence instead of the server's text", async () => {
    window.history.replaceState(null, "", `/?user=${USER_ID}`);
    page.routes.push(
      onPath("GET", "/api/admin/licenses", { status: 200, body: [] }),
      on("GET", `/api/admin/users/${USER_ID}`, { status: 404, body: { status: 404 } }),
      onPath("POST", "/api/admin/licenses", { status: 409, body: { status: 409, detail: "duplicate key" } }),
    );
    await page.render(<LicensesPage />);
    await page.type(sq.licenses.activity, "padel");
    await page.type(sq.licenses.reason, "Second request from the club");
    await page.submit(sq.licenses.grant);
    expect(page.alerts()).toContain(sq.licenses.conflict);
    expect(page.text()).not.toContain("duplicate key");
  });

  it("revokes a licence only after the username is typed, and links to its history", async () => {
    let revoked = false;
    page.routes.push(
      onPath("GET", "/api/admin/licenses", () => ({ status: 200,
        body: [license(revoked ? { revokedAt: "2026-12-04T10:00:00Z" } : {})] })),
      on("POST", `/api/admin/licenses/${LICENSE_ID}/revoke`, () => {
        revoked = true;
        return { status: 200, body: license({ revokedAt: "2026-12-04T10:00:00Z" }) };
      }),
      on("GET", `/api/admin/licenses/${LICENSE_ID}/events`, { status: 200, body: [
        { id: "e2", actorUserId: "44444444-4444-4444-8444-444444444444", targetUserId: USER_ID, activitySlug: "football",
          action: "REVOKED", licenseExpiresAt: null, reason: "Left the club", occurredAt: "2026-12-04T10:00:00Z" },
      ] }),
    );
    await page.render(<LicensesPage />);
    await page.click(page.button(sq.licenses.revoke));
    expect(page.dialog()?.textContent).toContain(
      fill(sq.licenses.revokeConfirmTitle, { name: "@driton", activity: sq.licenses.activityNames.football }));
    expect(page.button(sq.licenses.revokeConfirm).disabled).toBe(true);

    await page.type(sq.reasonLabel, "Left the club");
    await page.type(fill(sq.shell.confirmType, { name: "@driton" }), "@driton");
    await page.submit(sq.licenses.revokeConfirm);

    expect(page.lastCall("POST", "/api/admin/licenses")).toEqual({
      url: `/api/admin/licenses/${LICENSE_ID}/revoke`, method: "POST", body: { reason: "Left the club" },
    });
    expect(page.dialog()).toBeNull();
    expect(page.text()).toContain(fill(sq.licenses.revoked, {
      name: "@driton", activity: sq.licenses.activityNames.football, reason: "Left the club",
    }));
    expect(page.text()).toContain(sq.licenses.statuses.REVOKED);
    expect(page.hasButton(sq.licenses.revoke)).toBe(false);

    await page.click(page.button(sq.shell.seeAudit));
    expect(page.text()).toContain(fill(sq.licenses.historyTitle, { name: "@driton" }));
    expect(page.text()).toContain(sq.licenses.eventActions.REVOKED);
  });

  it("tells a moderator that only super admins manage licences, in their language", async () => {
    page.routes.push(onPath("GET", "/api/admin/licenses", { status: 403, body: { status: 403 } }));
    await page.render(<LicensesPage />);
    expect(page.alerts().join(" ")).toContain(sq.licenses.denied);
    await page.click(page.button("English"));
    expect(page.alerts().join(" ")).toContain(en.licenses.denied);
    expect(page.hasButton(en.licenses.grant)).toBe(false);
  });

  it("switches the whole page and the html lang at once, remembers the language, and uses 24-hour times", async () => {
    page.routes.push(onPath("GET", "/api/admin/licenses", { status: 200, body: [license({ grantedAt: "2026-12-09T21:00:00Z" })] }));
    await page.render(<LicensesPage />);
    expect(document.documentElement.lang).toBe("sq");
    expect(page.text()).toContain("21:00");
    await page.click(page.button("Македонски"));
    expect(document.documentElement.lang).toBe("mk");
    expect(page.text()).toContain(getAdminOperationsCopy("mk").licenses.grant);
    expect(page.text()).not.toContain(sq.licenses.grant);
    expect(page.text()).toMatch(/9 дек\. 2026 г\., 21:00/);
    expect(window.localStorage.getItem("ekipa.admin.locale")).toBe("mk");
    await page.click(page.button("English"));
    expect(document.documentElement.lang).toBe("en");
    expect(page.text()).toContain("9 Dec 2026, 21:00");
    expect(page.text()).not.toMatch(/(AM|PM)/i);

    // A fresh visit opens in the remembered language.
    await page.cleanup();
    window.localStorage.setItem("ekipa.admin.locale", "mk");
    page = createHarness();
    window.localStorage.setItem("ekipa.admin.locale", "mk");
    page.routes.push(onPath("GET", "/api/admin/licenses", { status: 200, body: [] }));
    await page.render(<LicensesPage />);
    expect(document.documentElement.lang).toBe("mk");
  });

  it("shows a load error with a retry", async () => {
    let attempts = 0;
    page.routes.push(onPath("GET", "/api/admin/licenses", () => {
      attempts += 1;
      return attempts === 1 ? { status: 503, body: { status: 503 } } : { status: 200, body: [license()] };
    }));
    await page.render(<LicensesPage />);
    expect(page.text()).toContain(sq.shell.loadErrorTitle);
    await page.click(page.button(sq.shell.tryAgain));
    expect(page.text()).toContain("@driton");
  });
});
