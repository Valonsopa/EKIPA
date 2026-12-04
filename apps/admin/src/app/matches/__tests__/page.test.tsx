/**
 * @jest-environment jsdom
 */
import { getAdminOperationsCopy } from "@ekipa/i18n";
import { fill } from "@/components/ui";
import { auditEntry, createHarness, type Harness, on, onPath } from "@/test-support/page-harness";
import MatchesPage from "../page";

const sq = getAdminOperationsCopy("sq");
const MATCH_ID = "66666666-6666-4666-8666-666666666666";
const ENDED_ID = "77777777-7777-4777-8777-777777777777";
const future = new Date(Date.now() + 2 * 86_400_000).toISOString();
const later = new Date(Date.now() + 2 * 86_400_000 + 5_400_000).toISOString();

function match(overrides: Record<string, unknown> = {}) {
  return {
    id: MATCH_ID,
    title: "Friday five-a-side",
    activitySlug: "football",
    ownerUserId: "11111111-1111-4111-8111-111111111111",
    ownerUsername: "organiser_ilir",
    startAt: future,
    endAt: later,
    maxPlayers: 10,
    participantCount: 7,
    status: "OPEN",
    openReports: 1,
    createdAt: "2026-12-01T10:00:00Z",
    ...overrides,
  };
}

function detail(overrides: Record<string, unknown> = {}, history: unknown[] = []) {
  return {
    match: match(overrides),
    description: "Bring a dark shirt",
    participants: [
      { userId: "11111111-1111-4111-8111-111111111111", username: "organiser_ilir", joinedAt: "2026-12-01T10:00:00Z" },
      { userId: "22222222-2222-4222-8222-222222222222", username: "player_arta", joinedAt: "2026-12-01T11:00:00Z" },
    ],
    waitlistCount: 2,
    history,
  };
}

let page: Harness;

beforeEach(() => {
  page = createHarness();
  page.routes.push(
    onPath("GET", "/api/admin/matches", { status: 200, body: [match(), match({ id: ENDED_ID, title: "Last week's game", startAt: "2026-11-20T18:00:00Z", endAt: "2026-11-20T19:30:00Z" })] }),
    on("GET", `/api/admin/matches/${MATCH_ID}`, { status: 200, body: detail() }),
    on("GET", `/api/admin/matches/${ENDED_ID}`, { status: 200, body: detail({ id: ENDED_ID, startAt: "2026-11-20T18:00:00Z", endAt: "2026-11-20T19:30:00Z" }) }),
  );
});

afterEach(async () => {
  await page.cleanup();
});

describe("matches page", () => {
  it("lists matches with players and filters by status", async () => {
    await page.render(<MatchesPage />);
    expect(page.text()).toContain("Friday five-a-side");
    expect(page.text()).toContain("7/10");
    expect(page.text()).toContain("organiser_ilir");

    await page.type(sq.statusFilter, "CANCELLED");
    await page.submit(sq.apply);
    expect(page.lastCall("GET", "/api/admin/matches")?.url).toBe("/api/admin/matches?status=CANCELLED");
  });

  it("shows the participants and cancels the match with a reason", async () => {
    page.routes.unshift(on("POST", `/api/admin/matches/${MATCH_ID}/cancel`, {
      status: 200,
      body: detail({ status: "CANCELLED" }, [auditEntry({ action: "MATCH_CANCELLED", subjectType: "MATCH",
        subjectId: MATCH_ID, reason: "Venue closed by the city" })]),
    }));
    await page.render(<MatchesPage />);
    await page.click(page.button(sq.open));
    expect(page.text()).toContain(sq.matches.participants);
    expect(page.text()).toContain("player_arta");
    expect(page.text()).toContain("Bring a dark shirt");

    await page.click(page.button(sq.matches.cancel));
    expect(page.dialog()?.textContent).toContain(fill(sq.matches.cancelConfirmTitle, { name: "Friday five-a-side" }));
    expect(page.dialog()?.textContent).toContain(sq.shell.cannotUndo);
    await page.type(sq.reasonLabel, "Venue closed by the city");
    await page.type(fill(sq.shell.confirmType, { name: "Friday five-a-side" }), "Friday five-a-side");
    await page.submit(sq.matches.cancelConfirm);

    expect(page.lastCall("POST", "/api/admin/matches")).toEqual({
      url: `/api/admin/matches/${MATCH_ID}/cancel`,
      method: "POST",
      body: { reason: "Venue closed by the city" },
    });
    expect(page.text()).toContain(sq.matches.cancelled);
    expect(page.text()).toContain(sq.auditAction.MATCH_CANCELLED);
    expect(page.hasButton(sq.matches.cancel)).toBe(false);
  });

  it("offers no cancellation for a match that has already ended", async () => {
    await page.render(<MatchesPage />);
    const openButtons = Array.from(page.container.querySelectorAll("button"))
      .filter((node) => node.textContent === sq.open);
    await page.click(openButtons[1]);
    expect(page.text()).toContain(sq.matches.participants);
    expect(page.hasButton(sq.matches.cancel)).toBe(false);
  });

  it("refuses a filter value the route handler rejects with a translated message", async () => {
    page.routes.unshift(on("GET", "/api/admin/matches?q=", { status: 400, body: { status: 400 } }));
    await page.render(<MatchesPage />);
    await page.type(sq.search, "x");
    await page.submit(sq.apply);
    expect(page.text()).toContain(sq.invalidRequest);
  });
});
