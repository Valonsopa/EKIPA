/**
 * Shapes and request checks of the admin panel (T07): dashboard, users, content, matches and tournaments.
 * No server-only imports here: the pages import this file too.
 */

export { UUID_PATTERN } from "./moderation";

export const REASON_MIN = 5;
export const REASON_MAX = 500;
/** One year, the server's limit for a suspension. */
export const DURATION_MAX_HOURS = 8760;
export const QUERY_MAX = 100;
/** The server's page size limit. */
export const PAGE_SIZE = 50;

export const USER_STATUSES = ["ACTIVE", "MUTED", "SUSPENDED", "DELETED"] as const;
export const STAFF_ROLES = ["SUPER_ADMIN", "MODERATOR"] as const;
export const POST_STATUSES = ["OPEN", "CLOSED", "EXPIRED", "REMOVED"] as const;
export const MATCH_STATUSES = ["OPEN", "FULL", "CANCELLED"] as const;
export const TOURNAMENT_STATUSES = ["REGISTRATION", "GROUP_STAGE", "KNOCKOUT", "COMPLETED", "CANCELLED"] as const;
export const AUDIT_ACTIONS = [
  "REVIEW_STARTED", "WARN", "MUTE", "SUSPEND", "DISMISS", "APPEAL_UPHELD", "APPEAL_OVERTURNED",
  "USER_RESTORED", "POST_REMOVED", "MATCH_CANCELLED", "TOURNAMENT_CANCELLED",
] as const;

export type UserStatus = (typeof USER_STATUSES)[number];
export type StaffRole = (typeof STAFF_ROLES)[number];
export type PostStatus = (typeof POST_STATUSES)[number];
export type MatchStatus = (typeof MATCH_STATUSES)[number];
export type TournamentStatus = (typeof TOURNAMENT_STATUSES)[number];
export type AuditAction = (typeof AUDIT_ACTIONS)[number];

export type AuditEntry = {
  id: string;
  source: "MODERATION" | "ADMIN";
  action: AuditAction;
  actorUserId: string;
  actorUsername: string | null;
  subjectType: "USER" | "POST" | "MATCH" | "TOURNAMENT";
  subjectId: string;
  targetUserId: string | null;
  reason: string;
  sanctionEndsAt: string | null;
  occurredAt: string;
};

export type UserSummary = {
  id: string;
  username: string | null;
  displayName: string | null;
  email: string | null;
  emailVerified: boolean;
  roles: StaffRole[];
  status: UserStatus;
  mutedUntil: string | null;
  suspendedUntil: string | null;
  openReports: number;
  createdAt: string;
  deletedAt: string | null;
};

export type UserDetail = {
  user: UserSummary;
  city: string | null;
  locale: string | null;
  activities: string[];
  deletionScheduledFor: string | null;
  matchesOrganised: number;
  teamsOwned: number;
  reportsFiled: number;
  history: AuditEntry[];
};

export type PostSummary = {
  id: string;
  authorUserId: string;
  authorUsername: string | null;
  activitySlug: string;
  mode: string;
  message: string | null;
  visibility: string;
  status: PostStatus;
  expiresAt: string;
  createdAt: string;
  removedAt: string | null;
  openReports: number;
};

export type PostDetail = { post: PostSummary; history: AuditEntry[] };

export type MatchSummary = {
  id: string;
  title: string;
  activitySlug: string;
  ownerUserId: string;
  ownerUsername: string | null;
  startAt: string;
  endAt: string;
  maxPlayers: number;
  participantCount: number;
  status: MatchStatus;
  openReports: number;
  createdAt: string;
};

export type MatchDetail = {
  match: MatchSummary;
  description: string | null;
  participants: { userId: string; username: string | null; joinedAt: string }[];
  waitlistCount: number;
  history: AuditEntry[];
};

export type TournamentSummary = {
  id: string;
  name: string;
  activitySlug: string;
  organiserUserId: string;
  organiserUsername: string | null;
  format: string;
  status: TournamentStatus;
  teamCount: number;
  createdAt: string;
  cancelledAt: string | null;
};

export type TournamentDetail = {
  tournament: TournamentSummary;
  cancelReason: string | null;
  teams: { teamId: string; name: string }[];
  fixtureCount: number;
  completedFixtureCount: number;
  openDisputes: number;
  history: AuditEntry[];
};

export const DASHBOARD_COUNTS = [
  "usersTotal", "usersNewLast7Days", "usersSuspended", "usersMuted", "pendingAccountDeletions", "openReports",
  "openAppeals", "openPosts", "upcomingMatches", "activeTournaments", "openDisputes",
] as const;
export type DashboardCount = (typeof DASHBOARD_COUNTS)[number];
export type Dashboard = Record<DashboardCount, number> & { generatedAt: string };

export type ReasonPayload = { reason: string };
export type SuspendPayload = { reason: string; durationHours: number };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function includes<T extends string>(values: readonly T[], value: unknown): value is T {
  return typeof value === "string" && (values as readonly string[]).includes(value);
}

function hasHistory(value: Record<string, unknown>): boolean {
  return Array.isArray(value.history) && value.history.every(isAuditEntry);
}

export function isAuditEntry(value: unknown): value is AuditEntry {
  return isRecord(value)
    && typeof value.id === "string"
    && includes(AUDIT_ACTIONS, value.action)
    && typeof value.reason === "string"
    && typeof value.occurredAt === "string";
}

export function isUserSummary(value: unknown): value is UserSummary {
  return isRecord(value)
    && typeof value.id === "string"
    && includes(USER_STATUSES, value.status)
    && Array.isArray(value.roles)
    && typeof value.openReports === "number";
}

export function isUserDetail(value: unknown): value is UserDetail {
  return isRecord(value) && isUserSummary(value.user) && Array.isArray(value.activities) && hasHistory(value);
}

export function isPostSummary(value: unknown): value is PostSummary {
  return isRecord(value)
    && typeof value.id === "string"
    && typeof value.authorUserId === "string"
    && includes(POST_STATUSES, value.status);
}

export function isPostDetail(value: unknown): value is PostDetail {
  return isRecord(value) && isPostSummary(value.post) && hasHistory(value);
}

export function isMatchSummary(value: unknown): value is MatchSummary {
  return isRecord(value)
    && typeof value.id === "string"
    && typeof value.title === "string"
    && includes(MATCH_STATUSES, value.status)
    && typeof value.participantCount === "number";
}

export function isMatchDetail(value: unknown): value is MatchDetail {
  return isRecord(value) && isMatchSummary(value.match) && Array.isArray(value.participants) && hasHistory(value);
}

export function isTournamentSummary(value: unknown): value is TournamentSummary {
  return isRecord(value)
    && typeof value.id === "string"
    && typeof value.name === "string"
    && includes(TOURNAMENT_STATUSES, value.status);
}

export function isTournamentDetail(value: unknown): value is TournamentDetail {
  return isRecord(value) && isTournamentSummary(value.tournament) && Array.isArray(value.teams) && hasHistory(value);
}

export function isDashboard(value: unknown): value is Dashboard {
  return isRecord(value)
    && typeof value.generatedAt === "string"
    && DASHBOARD_COUNTS.every((key) => typeof value[key] === "number");
}

function validReason(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const reason = value.trim();
  return reason.length >= REASON_MIN && reason.length <= REASON_MAX ? reason : null;
}

/** A reason of 5 to 500 characters (remove, cancel, restore). */
export function parseReason(body: unknown): ReasonPayload | null {
  if (!isRecord(body)) return null;
  const reason = validReason(body.reason);
  return reason === null ? null : { reason };
}

/** A reason and a whole number of hours from 1 to 8760. */
export function parseSuspension(body: unknown): SuspendPayload | null {
  if (!isRecord(body)) return null;
  const reason = validReason(body.reason);
  const hours = body.durationHours;
  const parsed = typeof hours === "string" && /^\d+$/.test(hours.trim()) ? Number(hours) : hours;
  if (reason === null || typeof parsed !== "number" || !Number.isInteger(parsed)
    || parsed < 1 || parsed > DURATION_MAX_HOURS) {
    return null;
  }
  return { reason, durationHours: parsed };
}

export type ListFilter = { name: string; allowed?: readonly string[]; pattern?: RegExp; max?: number };

const PAGE_FILTERS: ListFilter[] = [
  { name: "limit", pattern: /^\d{1,3}$/ },
  { name: "offset", pattern: /^\d{1,6}$/ },
];
const TEXT_FILTER: ListFilter = { name: "q", max: QUERY_MAX };
const ACTIVITY_FILTER: ListFilter = { name: "activity", pattern: /^[a-z0-9-]{1,80}$/ };

/** The query parameters each admin list accepts. Anything else is refused before it reaches the API. */
export const LIST_FILTERS = {
  users: [TEXT_FILTER, { name: "status", allowed: USER_STATUSES }, { name: "role", allowed: STAFF_ROLES },
    ...PAGE_FILTERS],
  posts: [TEXT_FILTER, { name: "status", allowed: POST_STATUSES }, ACTIVITY_FILTER, ...PAGE_FILTERS],
  matches: [TEXT_FILTER, { name: "status", allowed: MATCH_STATUSES }, ACTIVITY_FILTER, ...PAGE_FILTERS],
  tournaments: [TEXT_FILTER, { name: "status", allowed: TOURNAMENT_STATUSES }, ACTIVITY_FILTER, ...PAGE_FILTERS],
} satisfies Record<string, ListFilter[]>;

/**
 * Rebuilds a list query from known, checked parameters only (empty values are dropped).
 * Returns null when a parameter is unknown or has an invalid value.
 */
export function buildListQuery(search: URLSearchParams, filters: readonly ListFilter[]): string | null {
  const query = new URLSearchParams();
  for (const [name, raw] of search.entries()) {
    const filter = filters.find((candidate) => candidate.name === name);
    if (!filter || query.has(name)) return null;
    const value = raw.trim();
    if (value === "") continue;
    if (filter.allowed && !filter.allowed.includes(value)) return null;
    if (filter.pattern && !filter.pattern.test(value)) return null;
    if (filter.max !== undefined && value.length > filter.max) return null;
    query.set(name, value);
  }
  const text = query.toString();
  return text ? `?${text}` : "";
}
