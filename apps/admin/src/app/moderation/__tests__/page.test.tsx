/**
 * @jest-environment jsdom
 */
import { getAdminModerationCopy, getAdminOperationsCopy } from "@ekipa/i18n";
import { fill } from "@/components/ui";
import { type Call, createHarness, type Harness, type Route } from "@/test-support/page-harness";
import ModerationPage from "../page";

const sq = getAdminModerationCopy("sq");
const ops = getAdminOperationsCopy("sq");
const en = getAdminModerationCopy("en");
const REPORT_ID = "6f1c2b9e-1d2a-4c3b-8e4f-5a6b7c8d9e0f";
const APPEAL_ID = "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d";


function report(overrides: Record<string, unknown> = {}) {
  return {
    id: REPORT_ID,
    targetType: "USER",
    targetId: "11111111-1111-4111-8111-111111111111",
    targetUserId: "11111111-1111-4111-8111-111111111111",
    targetUsername: "rough_player",
    reporterUserId: "22222222-2222-4222-8222-222222222222",
    reporterUsername: "fair_player",
    reasonCode: "HARASSMENT",
    details: "Insults after the match",
    status: "OPEN",
    reviewerUserId: null,
    openReportsAgainstTarget: 2,
    createdAt: "2026-12-01T10:00:00Z",
    resolvedAt: null,
    history: [],
    ...overrides,
  };
}

function appeal(overrides: Record<string, unknown> = {}) {
  return {
    id: APPEAL_ID,
    actionId: "33333333-3333-4333-8333-333333333333",
    reportId: REPORT_ID,
    action: "SUSPEND",
    actionReason: "Threats in chat",
    actionActorUserId: "44444444-4444-4444-8444-444444444444",
    actionActorUsername: "mod_ana",
    sanctionEndsAt: "2026-12-04T10:00:00Z",
    appellantUserId: "11111111-1111-4111-8111-111111111111",
    appellantUsername: "rough_player",
    message: "My brother used my phone.",
    status: "OPEN",
    createdAt: "2026-12-02T10:00:00Z",
    decidedAt: null,
    decidedBy: null,
    decisionReason: null,
    ...overrides,
  };
}

const queue: Route = (call) =>
  call.method === "GET" && call.url.startsWith("/api/admin/moderation/reports") && !call.url.includes(REPORT_ID)
    ? { status: 200, body: [report()] }
    : undefined;

let page: Harness;
let calls: Call[];
let routes: Route[];
let container: HTMLDivElement;

beforeEach(() => {
  page = createHarness();
  calls = page.calls;
  routes = page.routes;
  container = page.container;
});

afterEach(async () => {
  await page.cleanup();
});

const render = () => page.render(<ModerationPage />);
const button = (label: string) => page.button(label);
const click = (element: HTMLElement) => page.click(element);
const type = (label: string, value: string) => page.type(label, value);

describe("moderation queue page", () => {
  it("shows the open reports from the queue with the target, the reason and the state", async () => {
    routes.push(queue);
    await render();

    expect(calls[0]).toEqual({ url: "/api/admin/moderation/reports", method: "GET", body: undefined });
    expect(container.textContent).toContain(sq.title);
    expect(container.querySelector("tbody th[scope=row]")?.textContent).toBe(`${sq.targetType.USER} · @rough_player`);
    expect(container.textContent).toContain(sq.reason.HARASSMENT);
    expect(container.textContent).toContain(sq.status.OPEN);
    expect(container.querySelector("tbody td.is-numeric")?.textContent).toBe(`2${sq.openAgainstTarget.replace("{count}", "2")}`);

    // The language can be switched.
    await click(button("English"));
    expect(container.textContent).toContain(en.title);
    expect(container.textContent).toContain(en.reason.HARASSMENT);
  });

  it("asks to sign in when there is no session, then loads the queue", async () => {
    let signedIn = false;
    routes.push((call) => (call.url === "/api/auth/login" ? (signedIn = true, { status: 200, body: {} }) : undefined));
    routes.push((call) => (signedIn ? queue(call) : { status: 401, body: { status: 401 } }));
    await render();

    expect(container.textContent).toContain(ops.signInTitle);
    await type(ops.email, "mod@example.test");
    await type(ops.password, "Secure-test-password-2026");
    await click(button(ops.signIn));

    expect(calls.find((call) => call.url === "/api/auth/login")?.body)
      .toEqual({ email: "mod@example.test", password: "Secure-test-password-2026" });
    expect(container.textContent).toContain("rough_player");
  });

  it("tells a signed-in user without the moderator role that access is denied", async () => {
    routes.push(() => ({ status: 403, body: { status: 403 } }));
    await render();

    expect(container.querySelector("[role=alert]")?.textContent).toContain(sq.accessDenied);
    expect(container.textContent).not.toContain(sq.startReview);
  });

  it("opens a report, starts the review and records a suspension with its duration and reason", async () => {
    let current = report();
    routes.push((call) => {
      if (call.url === `/api/admin/moderation/reports/${REPORT_ID}/review`) {
        current = report({ status: "UNDER_REVIEW", history: [{
          id: "h1", reportId: REPORT_ID, appealId: null, actorUserId: "m1", actorUsername: "mod_ana",
          targetUserId: current.targetUserId, action: "REVIEW_STARTED", reason: "Review started",
          sanctionEndsAt: null, occurredAt: "2026-12-03T09:00:00Z",
        }] });
        return { status: 200, body: current };
      }
      if (call.url === `/api/admin/moderation/reports/${REPORT_ID}/actions`) {
        current = report({ status: "ACTIONED", history: [...current.history, {
          id: "h2", reportId: REPORT_ID, appealId: null, actorUserId: "m1", actorUsername: "mod_ana",
          targetUserId: current.targetUserId, action: "SUSPEND", reason: "Threats in chat",
          sanctionEndsAt: "2026-12-06T09:00:00Z", occurredAt: "2026-12-03T09:05:00Z",
        }] });
        return { status: 200, body: { id: "h2", action: "SUSPEND" } };
      }
      if (call.url === `/api/admin/moderation/reports/${REPORT_ID}`) return { status: 200, body: current };
      return undefined;
    });
    routes.push(queue);
    await render();

    await click(button(sq.openReport));
    expect(container.textContent).toContain("Insults after the match");
    expect(container.textContent).toContain("fair_player");

    await click(button(sq.startReview));
    expect(calls.some((call) => call.method === "POST" && call.url.endsWith("/review"))).toBe(true);
    expect(container.textContent).toContain(sq.reviewStarted);
    expect(container.textContent).toContain(sq.action.REVIEW_STARTED);

    await type(sq.actionLabel, "SUSPEND");
    await type(sq.durationHours, "72");
    await type(sq.decisionReason, "  Threats in chat ");
    await click(button(sq.submitDecision));

    // A suspension is a ban: nothing is sent until the username is typed back.
    expect(calls.some((call) => call.url.endsWith("/actions"))).toBe(false);
    expect(page.dialog()?.textContent).toContain(
      fill(sq.confirmSanctionTitle, { action: sq.action.SUSPEND, name: "@rough_player" }));
    expect(button(sq.confirmDecision).disabled).toBe(true);
    await type(fill(ops.shell.confirmType, { name: "@rough_player" }), "@rough_player");
    await click(button(sq.confirmDecision));

    const decision = calls.find((call) => call.url.endsWith("/actions"));
    expect(decision).toEqual({
      url: `/api/admin/moderation/reports/${REPORT_ID}/actions`,
      method: "POST",
      body: { action: "SUSPEND", reason: "Threats in chat", durationHours: 72 },
    });
    expect(page.dialog()).toBeNull();
    expect(container.textContent).toContain(fill(sq.decisionSavedFor, { action: sq.action.SUSPEND, name: "@rough_player" }));
    // The audit history now shows the suspension, and a decided report has no decision form any more.
    expect(container.textContent).toContain(sq.action.SUSPEND);
    expect(container.textContent).toContain("mod_ana");
    expect(container.textContent).not.toContain(sq.submitDecision);
  });

  it("does not send a decision without a valid reason or, for a mute, a duration", async () => {
    routes.push((call) => (call.url === `/api/admin/moderation/reports/${REPORT_ID}`
      ? { status: 200, body: report({ status: "UNDER_REVIEW" }) } : undefined));
    routes.push(queue);
    await render();
    await click(button(sq.openReport));

    await type(sq.decisionReason, "bad");
    await click(button(sq.submitDecision));
    expect(container.querySelector("[role=alert]")?.textContent).toBe(sq.reasonRequired);

    await type(sq.actionLabel, "MUTE");
    await type(sq.decisionReason, "Spamming the posts");
    await click(button(sq.submitDecision));
    expect(container.querySelector("[role=alert]")?.textContent).toBe(sq.durationRequired);
    expect(calls.some((call) => call.url.endsWith("/actions"))).toBe(false);
  });

  it("shows the API's reason when a report was already decided by someone else", async () => {
    routes.push((call) => {
      if (call.url.endsWith("/actions")) return { status: 409, body: { status: 409, code: "REPORT_ALREADY_CLOSED" } };
      if (call.url === `/api/admin/moderation/reports/${REPORT_ID}`) return { status: 200, body: report() };
      return undefined;
    });
    routes.push(queue);
    await render();
    await click(button(sq.openReport));

    await type(sq.decisionReason, "No rule was broken");
    await type(sq.actionLabel, "DISMISS");
    await click(button(sq.submitDecision));

    expect(calls.find((call) => call.url.endsWith("/actions"))?.body)
      .toEqual({ action: "DISMISS", reason: "No rule was broken", durationHours: null });
    expect(container.querySelector("[role=alert]")?.textContent).toBe(sq.alreadyClosed);
  });

  it("lists appeals and overturns one with a reason", async () => {
    let appeals = [appeal()];
    routes.push((call) => {
      if (call.url === `/api/admin/moderation/appeals/${APPEAL_ID}/decision`) {
        appeals = [];
        return { status: 200, body: appeal({ status: "OVERTURNED" }) };
      }
      if (call.url === "/api/admin/moderation/appeals") return { status: 200, body: appeals };
      return undefined;
    });
    routes.push(queue);
    await render();

    await click(button(sq.tabAppeals));
    expect(container.textContent).toContain("My brother used my phone.");
    expect(container.textContent).toContain(sq.action.SUSPEND);
    expect(container.textContent).toContain("mod_ana");

    await click(button(sq.overturn));
    expect(container.querySelector("[role=alert]")?.textContent).toBe(sq.reasonRequired);

    await type(sq.appealReason, "Account was shared");
    await click(button(sq.overturn));
    expect(calls.find((call) => call.url.endsWith("/decision"))).toEqual({
      url: `/api/admin/moderation/appeals/${APPEAL_ID}/decision`,
      method: "POST",
      body: { outcome: "OVERTURNED", reason: "Account was shared" },
    });
    expect(container.textContent).toContain(
      fill(sq.appealDecidedFor, { name: "@rough_player", outcome: sq.appealStatus.OVERTURNED }));
    expect(container.textContent).toContain(sq.emptyAppeals);
  });

  it("explains when the moderator who decided tries to judge the appeal", async () => {
    routes.push((call) => {
      if (call.url.endsWith("/decision")) return { status: 403, body: { status: 403, code: "APPEAL_REVIEWER_CONFLICT" } };
      if (call.url === "/api/admin/moderation/appeals") return { status: 200, body: [appeal()] };
      return undefined;
    });
    routes.push(queue);
    await render();
    await click(button(sq.tabAppeals));

    await type(sq.appealReason, "I stand by it");
    await click(button(sq.uphold));

    expect(calls.find((call) => call.url.endsWith("/decision"))?.body)
      .toEqual({ outcome: "UPHELD", reason: "I stand by it" });
    expect(container.querySelector("[role=alert]")?.textContent).toBe(sq.reviewerConflict);
  });
  it("shows a clear empty queue, and a way back from an empty filter", async () => {
    routes.push((call) => (call.url.startsWith("/api/admin/moderation/reports") ? { status: 200, body: [] } : undefined));
    await render();
    expect(container.textContent).toContain(sq.emptyReportsTitle);
    expect(container.textContent).toContain(sq.emptyReports);
    expect(container.querySelector("table")).toBeNull();

    await type(sq.filterLabel, "DISMISSED");
    expect(page.lastCall("GET", "/api/admin/moderation/reports")?.url).toBe("/api/admin/moderation/reports?status=DISMISSED");
    expect(container.textContent).toContain(sq.emptyFilteredTitle);
    await click(button(sq.showWaiting));
    expect(page.lastCall("GET", "/api/admin/moderation/reports")?.url).toBe("/api/admin/moderation/reports");
    expect(container.textContent).toContain(sq.emptyReportsTitle);
  });

  it("shows an empty appeals list", async () => {
    routes.push((call) => (call.url === "/api/admin/moderation/appeals" ? { status: 200, body: [] } : undefined));
    routes.push(queue);
    await render();
    await click(button(sq.tabAppeals));
    expect(container.textContent).toContain(sq.emptyAppealsTitle);
    expect(container.textContent).toContain(sq.emptyAppeals);
  });

  it("shows a translated load error with a retry instead of the server's text", async () => {
    let attempts = 0;
    routes.push((call) => {
      if (!call.url.startsWith("/api/admin/moderation/reports")) return undefined;
      attempts += 1;
      return attempts === 1 ? { status: 500, body: { status: 500, detail: "NullPointerException" } } : queue(call);
    });
    await render();
    expect(container.textContent).toContain(sq.loadErrorTitle);
    expect(page.alerts().join(" ")).toContain(sq.apiError);
    expect(container.textContent).not.toContain("NullPointerException");

    await click(button(sq.tryAgain));
    expect(container.textContent).toContain("@rough_player");
  });

  it("cancels a mute from the confirmation without sending it", async () => {
    routes.push((call) => (call.url === `/api/admin/moderation/reports/${REPORT_ID}`
      ? { status: 200, body: report({ status: "UNDER_REVIEW" }) } : undefined));
    routes.push(queue);
    await render();
    await click(button(sq.openReport));
    await type(sq.actionLabel, "MUTE");
    await type(sq.durationHours, "24");
    await type(sq.decisionReason, "Spamming the posts");
    await click(button(sq.submitDecision));
    expect(page.dialog()).not.toBeNull();
    await click(button(ops.shell.goBack));
    expect(page.dialog()).toBeNull();
    expect(calls.some((call) => call.url.endsWith("/actions"))).toBe(false);
  });
});
