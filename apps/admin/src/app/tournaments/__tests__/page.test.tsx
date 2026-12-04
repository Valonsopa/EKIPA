/**
 * @jest-environment jsdom
 */
import { getAdminOperationsCopy } from "@ekipa/i18n";
import { fill } from "@/components/ui";
import { auditEntry, createHarness, type Harness, on, onPath } from "@/test-support/page-harness";
import TournamentsPage from "../page";

const sq = getAdminOperationsCopy("sq");
const TOURNAMENT_ID = "88888888-8888-4888-8888-888888888888";

function tournament(overrides: Record<string, unknown> = {}) {
  return {
    id: TOURNAMENT_ID,
    name: "Winter Cup",
    activitySlug: "football",
    organiserUserId: "11111111-1111-4111-8111-111111111111",
    organiserUsername: "organiser_ilir",
    format: "GROUPS_KNOCKOUT",
    status: "GROUP_STAGE",
    teamCount: 8,
    createdAt: "2026-11-01T10:00:00Z",
    cancelledAt: null,
    ...overrides,
  };
}

function detail(overrides: Record<string, unknown> = {}, extra: Record<string, unknown> = {}) {
  return {
    tournament: tournament(overrides),
    cancelReason: null,
    teams: [{ teamId: "33333333-3333-4333-8333-333333333333", name: "FC Drita" }],
    fixtureCount: 12,
    completedFixtureCount: 5,
    openDisputes: 1,
    history: [],
    ...extra,
  };
}

let page: Harness;

beforeEach(() => {
  page = createHarness();
  page.routes.push(
    onPath("GET", "/api/admin/tournaments", { status: 200, body: [tournament()] }),
    on("GET", `/api/admin/tournaments/${TOURNAMENT_ID}`, { status: 200, body: detail() }),
  );
});

afterEach(async () => {
  await page.cleanup();
});

describe("tournaments page", () => {
  it("shows a tournament's progress and cancels it with a reason", async () => {
    page.routes.unshift(on("POST", `/api/admin/tournaments/${TOURNAMENT_ID}/cancel`, {
      status: 200,
      body: detail({ status: "CANCELLED", cancelledAt: "2026-12-03T10:00:00Z" }, {
        cancelReason: "Organiser fraud",
        history: [auditEntry({ action: "TOURNAMENT_CANCELLED", reason: "Organiser fraud" })],
      }),
    }));
    await page.render(<TournamentsPage />);
    expect(page.text()).toContain("Winter Cup");
    expect(page.text()).toContain(sq.tournaments.formats.GROUPS_KNOCKOUT);
    await page.click(page.button(sq.open));
    expect(page.text()).toContain("5/12");
    expect(page.text()).toContain("FC Drita");

    await page.click(page.button(sq.tournaments.cancel));
    await page.type(sq.reasonLabel, "Organiser fraud");
    await page.type(fill(sq.shell.confirmType, { name: "Winter Cup" }), "Winter Cup");
    await page.submit(sq.tournaments.cancelConfirm);
    expect(page.lastCall("POST", "/api/admin/tournaments")?.body).toEqual({ reason: "Organiser fraud" });
    expect(page.text()).toContain(sq.tournaments.cancelled);
    expect(page.text()).toContain(sq.tournaments.statuses.CANCELLED);
    expect(page.hasButton(sq.tournaments.cancel)).toBe(false);
  });
});
