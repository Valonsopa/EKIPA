/**
 * @jest-environment jsdom
 */
import { getAdminOperationsCopy } from "@ekipa/i18n";
import { fill } from "@/components/ui";
import { auditEntry, createHarness, type Harness, on, onPath } from "@/test-support/page-harness";
import ContentPage from "../page";

const sq = getAdminOperationsCopy("sq");
const mk = getAdminOperationsCopy("mk");
const POST_ID = "55555555-5555-4555-8555-555555555555";

function post(overrides: Record<string, unknown> = {}) {
  return {
    id: POST_ID,
    authorUserId: "11111111-1111-4111-8111-111111111111",
    authorUsername: "spam_bot",
    activitySlug: "football",
    mode: "PLAYER_LFG",
    message: "Buy cheap boots at example.test",
    visibility: "PUBLIC",
    status: "OPEN",
    expiresAt: "2026-12-05T10:00:00Z",
    createdAt: "2026-12-03T10:00:00Z",
    removedAt: null,
    openReports: 4,
    ...overrides,
  };
}

let page: Harness;

beforeEach(() => {
  page = createHarness();
  page.routes.push(
    onPath("GET", "/api/admin/content/posts", { status: 200, body: [post()] }),
    on("GET", `/api/admin/content/posts/${POST_ID}`, { status: 200, body: { post: post(), history: [] } }),
  );
});

afterEach(async () => {
  await page.cleanup();
});

describe("content page", () => {
  it("lists posts and filters them by text, status and activity", async () => {
    await page.render(<ContentPage />);
    expect(page.text()).toContain("Buy cheap boots at example.test");
    expect(page.text()).toContain(sq.content.statuses.OPEN);

    await page.type(sq.search, "boots");
    await page.type(sq.statusFilter, "OPEN");
    await page.type(sq.activityFilter, "football");
    await page.submit(sq.apply);
    expect(page.lastCall("GET", "/api/admin/content/posts")?.url)
      .toBe("/api/admin/content/posts?q=boots&status=OPEN&activity=football");
  });

  it("removes a post with a reason and then offers no second removal", async () => {
    page.routes.unshift(on("POST", `/api/admin/content/posts/${POST_ID}/remove`, {
      status: 200,
      body: {
        post: post({ status: "REMOVED", removedAt: "2026-12-03T11:00:00Z" }),
        history: [auditEntry({ action: "POST_REMOVED", subjectType: "POST", subjectId: POST_ID, reason: "Advertising" })],
      },
    }));
    await page.render(<ContentPage />);
    await page.click(page.button(sq.open));
    expect(page.text()).toContain(sq.content.removeTitle);
    expect(page.text()).toContain(sq.content.visibilities.PUBLIC);
    expect(page.text()).toContain(sq.idLabel);

    await page.click(page.button(sq.content.remove));
    await page.type(sq.reasonLabel, "Advertising");
    await page.type(fill(sq.shell.confirmType, { name: "@spam_bot" }), "@spam_bot");
    await page.submit(sq.content.removeConfirm);

    expect(page.lastCall("POST", "/api/admin/content/posts")).toEqual({
      url: `/api/admin/content/posts/${POST_ID}/remove`,
      method: "POST",
      body: { reason: "Advertising" },
    });
    expect(page.text()).toContain(sq.content.removed);
    expect(page.text()).toContain(sq.auditAction.POST_REMOVED);
    expect(page.text()).toContain(sq.content.statuses.REMOVED);
    expect(page.hasButton(sq.content.remove)).toBe(false);
  });

  it("shows Macedonian text and a translated error when the API fails", async () => {
    page.routes.unshift(on("POST", `/api/admin/content/posts/${POST_ID}/remove`, { status: 502, body: { status: 502 } }));
    await page.render(<ContentPage />);
    await page.click(page.button("Македонски"));
    expect(page.text()).toContain(mk.content.title);
    await page.click(page.button(mk.open));
    await page.click(page.button(mk.content.remove));
    await page.type(mk.reasonLabel, "Рекламирање");
    await page.type(fill(mk.shell.confirmType, { name: "@spam_bot" }), "@spam_bot");
    await page.submit(mk.content.removeConfirm);
    expect(page.dialog()?.textContent).toContain(mk.apiError);
  });
});
