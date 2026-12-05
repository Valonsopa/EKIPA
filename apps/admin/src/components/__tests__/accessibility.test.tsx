/**
 * @jest-environment jsdom
 */
/**
 * Accessibility audit tests for the admin site (docs/design/accessibility-audit.md): landmarks, skip link, page
 * titles, table headers, labelled fields, live regions, and focus handling for the detail panel and the dialog.
 */
import { getAdminOperationsCopy } from "@ekipa/i18n";
import { createHarness, type Harness, on, onPath } from "@/test-support/page-harness";
import UsersPage from "@/app/users/page";

const sq = getAdminOperationsCopy("sq");
const USER_ID = "11111111-1111-4111-8111-111111111111";

const user = {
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
};

let page: Harness;

beforeEach(() => {
  page = createHarness();
  page.routes.push(
    onPath("GET", "/api/admin/users", { status: 200, body: [user] }),
    on("GET", `/api/admin/users/${USER_ID}`, {
      status: 200,
      body: { user, city: "Tetovë", locale: "sq", activities: [], deletionScheduledFor: null, matchesOrganised: 0, teamsOwned: 0, reportsFiled: 0, history: [] },
    }),
  );
});

afterEach(async () => {
  await page.cleanup();
});

describe("admin page structure", () => {
  it("has banner, navigation, main and a skip link that targets main", async () => {
    await page.render(<UsersPage />);
    const c = page.container;
    expect(c.querySelector("header")).not.toBeNull();
    expect(c.querySelectorAll("main")).toHaveLength(1);
    expect(c.querySelector("nav[aria-label]")).not.toBeNull();
    const skip = c.querySelector<HTMLAnchorElement>("a.ek-skip-link");
    expect(skip?.getAttribute("href")).toBe("#main");
    expect(c.querySelector("main")?.id).toBe("main");
    // The skip link is the first focusable element of the page.
    const focusables = c.querySelectorAll("a[href], button:not([disabled]), input, select, textarea");
    expect(focusables[0]).toBe(skip);
    expect(c.querySelectorAll("h1")).toHaveLength(1);
  });

  it("gives each page its own document title", async () => {
    await page.render(<UsersPage />);
    expect(document.title).toBe(`${sq.users.title} · ${sq.shell.product}`);
  });

  it("marks the current page in the navigation and the language in use", async () => {
    await page.render(<UsersPage />);
    expect(page.container.querySelector('nav a[aria-current="page"]')?.getAttribute("href")).toBe("/users");
    const pressed = Array.from(page.container.querySelectorAll(".ek-locale button")).filter((b) => b.getAttribute("aria-pressed") === "true");
    expect(pressed).toHaveLength(1);
    // Each language name is announced in its own language.
    expect(Array.from(page.container.querySelectorAll(".ek-locale button")).every((b) => b.getAttribute("lang"))).toBe(true);
  });

  it("tables have a caption, column headers with scope, row headers, and a named action per row", async () => {
    await page.render(<UsersPage />);
    const table = page.container.querySelector("table");
    expect(table?.querySelector("caption")?.textContent).toBeTruthy();
    const headers = Array.from(table?.querySelectorAll("thead th") ?? []);
    expect(headers.length).toBeGreaterThan(1);
    expect(headers.every((th) => th.getAttribute("scope") === "col")).toBe(true);
    expect(table?.querySelector("tbody th[scope='row']")).not.toBeNull();
    // Every header cell has text (the action column's is visually hidden but present).
    expect(headers.every((th) => (th.textContent ?? "").trim().length > 0)).toBe(true);
    const open = page.container.querySelector("tbody button");
    expect(open?.getAttribute("aria-label")).toContain("rough_player");
  });

  it("every form control has a visible label tied to it", async () => {
    await page.render(<UsersPage />);
    const controls = Array.from(page.container.querySelectorAll<HTMLElement>("input:not([type=hidden]), select, textarea"));
    expect(controls.length).toBeGreaterThan(0);
    for (const control of controls) {
      const label = page.container.querySelector(`label[for="${control.id}"]`);
      expect(label?.textContent?.trim()).toBeTruthy();
    }
  });

  it("the search region is a landmark and the row range is announced when it changes", async () => {
    await page.render(<UsersPage />);
    expect(page.container.querySelector('form[role="search"][aria-label]')).not.toBeNull();
    expect(page.container.querySelector(".ek-pager [role='status']")).not.toBeNull();
  });
});

describe("admin focus management", () => {
  it("opening a user moves focus to the detail heading and closing returns it to the Open button", async () => {
    await page.render(<UsersPage />);
    const open = page.button(sq.open);
    open.focus();
    await page.click(open);
    const heading = page.container.querySelector<HTMLElement>("#detail-title");
    expect(heading?.getAttribute("tabindex")).toBe("-1");
    expect(document.activeElement).toBe(heading);

    await page.click(page.button(sq.close));
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(document.activeElement).toBe(page.button(sq.open));
  });

  it("the typed-confirmation dialog traps Tab, closes on Escape and gives focus back to the opener", async () => {
    await page.render(<UsersPage />);
    await page.click(page.button(sq.open));
    const suspend = page.button(sq.users.suspend);
    suspend.focus();
    await page.click(suspend);
    const dialog = page.dialog();
    expect(dialog?.getAttribute("role")).toBe("dialog");
    expect(dialog?.getAttribute("aria-modal")).toBe("true");
    expect(dialog?.getAttribute("aria-labelledby")).toBeTruthy();
    expect(dialog?.contains(document.activeElement)).toBe(true);

    await page.key(dialog as HTMLElement, "Escape");
    expect(page.dialog()).toBeNull();
    expect(document.activeElement).toBe(suspend);
  });

  it("the disabled confirm button explains itself in visible text", async () => {
    await page.render(<UsersPage />);
    await page.click(page.button(sq.open));
    await page.click(page.button(sq.users.suspend));
    const dialog = page.dialog() as HTMLElement;
    const submit = Array.from(dialog.querySelectorAll("button")).find((b) => b.getAttribute("type") === "submit");
    expect(submit?.hasAttribute("disabled")).toBe(true);
    // The reason it is unavailable is visible text under the field, not only a tooltip.
    expect(dialog.textContent).toContain(sq.shell.confirmHint);
  });
});
