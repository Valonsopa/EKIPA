/**
 * Shapes and request checks shared by the moderation route handlers and the moderation page (AC-19).
 * No server-only imports here: the page imports this file too.
 */

export const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const REPORT_STATUSES = ["OPEN", "UNDER_REVIEW", "ACTIONED", "DISMISSED"] as const;
export const APPEAL_STATUSES = ["OPEN", "UPHELD", "OVERTURNED"] as const;
export const DECISIONS = ["WARN", "MUTE", "SUSPEND", "DISMISS"] as const;
export const APPEAL_OUTCOMES = ["UPHELD", "OVERTURNED"] as const;
export const REASON_MIN = 5;
export const REASON_MAX = 500;
/** One year, the server's limit for a mute or suspension. */
export const DURATION_MAX_HOURS = 8760;

export type ReportStatus = (typeof REPORT_STATUSES)[number];
export type AppealStatus = (typeof APPEAL_STATUSES)[number];
export type Decision = (typeof DECISIONS)[number];
export type AppealOutcome = (typeof APPEAL_OUTCOMES)[number];
export type ActionType = Decision | "REVIEW_STARTED" | "APPEAL_UPHELD" | "APPEAL_OVERTURNED";

export type ModerationAction = {
  id: string;
  reportId: string | null;
  appealId: string | null;
  actorUserId: string;
  actorUsername: string;
  targetUserId: string;
  action: ActionType;
  reason: string;
  sanctionEndsAt: string | null;
  occurredAt: string;
};

export type QueueReport = {
  id: string;
  targetType: "USER" | "POST" | "MATCH" | "TEAM" | "MESSAGE";
  targetId: string;
  targetUserId: string;
  targetUsername: string;
  reporterUserId: string;
  reporterUsername: string;
  reasonCode: "SPAM" | "HARASSMENT" | "HATE" | "CHEATING" | "INAPPROPRIATE" | "IMPERSONATION" | "OTHER";
  details: string | null;
  status: ReportStatus;
  reviewerUserId: string | null;
  openReportsAgainstTarget: number;
  createdAt: string;
  resolvedAt: string | null;
  history: ModerationAction[];
  /** For a MESSAGE report: the reported text. */
  evidence?: string | null;
};

export type Appeal = {
  id: string;
  actionId: string;
  reportId: string | null;
  action: ActionType;
  actionReason: string;
  actionActorUserId: string;
  actionActorUsername: string;
  sanctionEndsAt: string | null;
  appellantUserId: string;
  appellantUsername: string;
  message: string;
  status: AppealStatus;
  createdAt: string;
  decidedAt: string | null;
  decidedBy: string | null;
  decisionReason: string | null;
};

export type DecisionPayload = { action: Decision; reason: string; durationHours: number | null };
export type AppealDecisionPayload = { outcome: AppealOutcome; reason: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function includes<T extends string>(values: readonly T[], value: unknown): value is T {
  return typeof value === "string" && (values as readonly string[]).includes(value);
}

function validReason(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const reason = value.trim();
  return reason.length >= REASON_MIN && reason.length <= REASON_MAX ? reason : null;
}

/** Checks a moderator decision: a reason, and a whole number of hours only for a mute or suspension. */
export function parseDecision(body: unknown): DecisionPayload | null {
  if (!isRecord(body) || !includes(DECISIONS, body.action)) return null;
  const reason = validReason(body.reason);
  if (reason === null) return null;
  const needsDuration = body.action === "MUTE" || body.action === "SUSPEND";
  const hours = body.durationHours;
  if (!needsDuration) {
    return hours === undefined || hours === null || hours === ""
      ? { action: body.action, reason, durationHours: null }
      : null;
  }
  const parsed = typeof hours === "string" && /^\d+$/.test(hours.trim()) ? Number(hours) : hours;
  if (typeof parsed !== "number" || !Number.isInteger(parsed) || parsed < 1 || parsed > DURATION_MAX_HOURS) {
    return null;
  }
  return { action: body.action, reason, durationHours: parsed };
}

export function parseAppealDecision(body: unknown): AppealDecisionPayload | null {
  if (!isRecord(body) || !includes(APPEAL_OUTCOMES, body.outcome)) return null;
  const reason = validReason(body.reason);
  return reason === null ? null : { outcome: body.outcome, reason };
}

export function parseReportStatus(value: string | null): ReportStatus | null | "invalid" {
  if (value === null || value === "") return null;
  return includes(REPORT_STATUSES, value) ? value : "invalid";
}

export function parseAppealStatus(value: string | null): AppealStatus | null | "invalid" {
  if (value === null || value === "") return null;
  return includes(APPEAL_STATUSES, value) ? value : "invalid";
}

export function isQueueReport(value: unknown): value is QueueReport {
  return isRecord(value)
    && typeof value.id === "string"
    && typeof value.targetType === "string"
    && typeof value.targetUserId === "string"
    && includes(REPORT_STATUSES, value.status)
    && Array.isArray(value.history);
}

export function isAppeal(value: unknown): value is Appeal {
  return isRecord(value)
    && typeof value.id === "string"
    && typeof value.actionId === "string"
    && typeof value.message === "string"
    && includes(APPEAL_STATUSES, value.status);
}
