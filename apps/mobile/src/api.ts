import * as SecureStore from "expo-secure-store";

const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:8080").replace(/\/$/, "");
const SESSION_KEY = "ekipa.session.v1";

export type SessionTokens = {
  sessionId: string;
  accessToken: string;
  refreshToken: string;
  accessExpiresAt: string;
  refreshExpiresAt: string;
};

export type Profile = {
  id: string;
  username: string;
  displayName: string;
  city: string | null;
  countryCode?: string | null;
  cityId?: string | null;
  showFlag?: boolean;
  bio: string | null;
  locale: "sq" | "mk" | "en";
  visibility: "PUBLIC" | "FRIENDS" | "PRIVATE";
  emailVerified: boolean;
  activitySlugs: string[];
  activityRanks: { activitySlug: string; rankCode: string }[];
};

export type Activity = {
  slug: string;
  name: string;
  description: string;
  iconKey: string;
  pilot: boolean;
  formats: { code: string; name: string }[];
};

export type PublicPlayer = {
  id: string;
  username: string;
  displayName: string;
  city: string | null;
  bio: string | null;
  locale: "sq" | "mk" | "en";
  activitySlugs: string[];
};

export type IndividualAvailabilityMode = "PLAYER_LFG" | "INDIVIDUAL_LTP";
export type TeamAvailabilityMode = "TEAM_LFO" | "TEAM_LTP";

export type SearchResult = {
  type: "ACTIVITY" | "PLAYER" | "AVAILABILITY" | "MATCH" | "TEAM" | "VENUE";
  id: string;
  title: string;
  subtitle: string | null;
  activitySlug: string | null;
  username: string | null;
  city: string | null;
  bio: string | null;
  /** Individual availability mode, or for TEAM results the team's open availability mode. */
  mode: IndividualAvailabilityMode | TeamAvailabilityMode | null;
  message: string | null;
  activitySlugs: string[];
  availableFrom: string | null;
  availableUntil: string | null;
  platform: string | null;
  matchStartAt: string | null;
  matchEndAt: string | null;
  maxPlayers: number | null;
  participantCount: number | null;
  availableSpots: number | null;
};

export type FriendRequest = {
  userId: string;
  username: string;
  displayName: string;
  status: "PENDING";
  incoming: boolean;
  updatedAt: string;
};

export type SocialUser = {
  id: string;
  username: string;
  displayName: string;
};

export type AvailabilityPost = {
  id: string;
  userId: string;
  username: string;
  displayName: string;
  activitySlug: string;
  mode: "PLAYER_LFG" | "INDIVIDUAL_LTP";
  message: string | null;
  visibility: "PUBLIC" | "FRIENDS" | "PRIVATE";
  status: "OPEN" | "CLOSED" | "EXPIRED";
  expiresAt: string;
  createdAt: string;
  availableFrom: string | null;
  availableUntil: string | null;
  platform: string | null;
};

export type AvailabilityMatch = {
  sourceAvailabilityId: string;
  id: string;
  userId: string;
  username: string;
  displayName: string;
  activitySlug: string;
  sourceMode: AvailabilityPost["mode"];
  mode: AvailabilityPost["mode"];
  city: string | null;
  message: string | null;
  expiresAt: string;
  sameCity: boolean;
  availableFrom: string | null;
  availableUntil: string | null;
  platform: string | null;
};

export type AvailabilityInvitation = {
  id: string;
  availabilityId: string;
  ownerUserId: string;
  ownerUsername: string;
  ownerDisplayName: string;
  inviteeUserId: string;
  inviteeUsername: string;
  inviteeDisplayName: string;
  activitySlug: string;
  mode: AvailabilityPost["mode"];
  message: string | null;
  status: "PENDING" | "ACCEPTED" | "DECLINED" | "CANCELLED";
  incoming: boolean;
  expiresAt: string;
  createdAt: string;
  updatedAt: string;
};

export type Match = {
  id: string;
  ownerId: string;
  ownerUsername: string;
  ownerDisplayName: string;
  activitySlug: string;
  title: string;
  description: string | null;
  startAt: string;
  endAt: string;
  maxPlayers: number;
  participantCount: number;
  availableSpots: number;
  status: "OPEN" | "FULL" | "CANCELLED";
  viewerStatus: "OWNER" | "PARTICIPANT" | "OFFERED" | "WAITLISTED" | "NONE";
  offerExpiresAt: string | null;
  resultText: string | null;
  resultSubmittedAt: string | null;
  createdAt: string;
  /** Contract section 3: where and in which format the match is played (null on older matches). */
  city?: string | null;
  place?: string | null;
  venueId?: string | null;
  format?: string | null;
};

export type MatchParticipant = {
  userId: string;
  username: string;
  displayName: string;
  joinedAt: string;
  checkedInAt: string | null;
};

export type CasualMatchResult = {
  matchId: string;
  resultText: string;
  submittedBy: string;
  submittedAt: string;
};

export type MatchInvitation = {
  id: string;
  matchId: string;
  matchTitle: string;
  activitySlug: string;
  inviterUserId: string;
  inviterUsername: string;
  inviteeUserId: string;
  inviteeUsername: string;
  status: "PENDING" | "ACCEPTED" | "DECLINED" | "CANCELLED";
  incoming: boolean;
  expiresAt: string;
  createdAt: string;
  updatedAt: string;
};

export type CasualSquad = {
  id: string;
  ownerId: string;
  ownerUsername: string;
  activitySlug: string;
  activityName: string;
  formatCode: string;
  name: string;
  description: string | null;
  maxMembers: number;
  memberCount: number;
  status: "OPEN" | "FULL" | "CANCELLED";
  viewerStatus: "OWNER" | "MEMBER" | "NONE";
  createdAt: string;
};

export type OfficialTeam = {
  id: string;
  ownerId: string;
  ownerUsername: string;
  activitySlug: string;
  activityName: string;
  name: string;
  description: string | null;
  cityId?: string | null;
  recruiting?: boolean;
  status: "PENDING" | "ACTIVE" | "ARCHIVED";
  memberCount: number;
  viewerStatus: "OWNER" | "CAPTAIN" | "MEMBER" | "NONE";
  createdAt: string;
};

export type TeamMatchStatus = "PROPOSED" | "CONFIRMED" | "DECLINED" | "CANCELLED";
export type TeamMatchViewerRole = "HOME_MANAGER" | "AWAY_MANAGER" | "REFEREE" | "PLAYER";

export type TeamMatchRosterEntry = {
  userId: string;
  username: string;
  displayName: string;
  teamId: string;
  checkedInAt: string | null;
  checkInMethod: "QR" | "REFEREE" | null;
  reportedByViewer: boolean;
};

/** A team-vs-team match. The roster is empty until the challenged team accepts and the roster is locked. */
export type TeamMatch = {
  id: string;
  activitySlug: string;
  homeTeamId: string;
  homeTeamName: string;
  awayTeamId: string;
  awayTeamName: string;
  challengedByUserId: string;
  refereeUserId: string | null;
  refereeUsername: string | null;
  startAt: string;
  endAt: string;
  location: string | null;
  message: string | null;
  status: TeamMatchStatus;
  rosterLockedAt: string | null;
  checkInOpensAt: string;
  viewerRoles: TeamMatchViewerRole[];
  roster: TeamMatchRosterEntry[];
  createdAt: string;
};

/** A short-lived, single-use QR check-in token for the signed-in player. */
export type CheckInToken = {
  matchId: string;
  userId: string;
  token: string;
  expiresAt: string;
};

export type NoShowReport = {
  id: string;
  matchId: string;
  reporterUserId: string;
  reportedUserId: string;
  reporterRole: "REFEREE" | "ORGANIZER" | "PARTICIPANT";
  note: string | null;
  status: "PENDING_REVIEW";
  createdAt: string;
};

export type OfficialTeamInvitation = {
  id: string;
  teamId: string;
  teamName: string;
  activitySlug: string;
  inviterUserId: string;
  inviterUsername: string;
  inviteeUserId: string;
  inviteeUsername: string;
  status: "PENDING" | "ACCEPTED" | "DECLINED" | "CANCELLED" | "EXPIRED";
  incoming: boolean;
  expiresAt: string;
  createdAt: string;
  updatedAt: string;
};

export type Venue = {
  id: string;
  name: string;
  city: string;
  address: string;
  latitude: number | null;
  longitude: number | null;
  activitySlugs: string[];
};

export type VenuePage = {
  items: Venue[];
  page: number;
  size: number;
  totalItems: number;
  hasNext: boolean;
};

export type TeamAvailability = {
  id: string;
  teamId: string;
  teamName: string;
  ownerUsername: string;
  activitySlug: string;
  activityName: string;
  memberCount: number;
  mode: TeamAvailabilityMode;
  formatCode: string | null;
  city: string | null;
  platform: string | null;
  message: string | null;
  status: "OPEN" | "CLOSED" | "EXPIRED";
  availableFrom: string | null;
  availableUntil: string | null;
  expiresAt: string;
  createdAt: string;
  updatedAt: string;
  viewerStatus: "OWNER" | "CAPTAIN" | "MEMBER" | "NONE";
};

export type OfficialTeamMember = {
  userId: string;
  username: string;
  displayName: string;
  role: "OWNER" | "CAPTAIN" | "MEMBER";
  joinedAt: string;
};

/** A bean-validation failure for one request field (contract section 1). */
export type FieldErrorCode = "REQUIRED" | "TOO_SHORT" | "TOO_LONG" | "INVALID_FORMAT" | "INVALID";
export type FieldError = { field: string; code: FieldErrorCode };

const FIELD_ERROR_CODES: readonly string[] = ["REQUIRED", "TOO_SHORT", "TOO_LONG", "INVALID_FORMAT", "INVALID"];

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    /** Stable machine-readable error code from the server, when it sends one. */
    readonly code?: string,
    /** VALIDATION_FAILED: which request fields were rejected and why. */
    readonly fieldErrors: readonly FieldError[] = [],
    /** RATE_LIMITED / TOO_MANY_ATTEMPTS: seconds from the Retry-After header. */
    readonly retryAfterSeconds?: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/** The request never reached the server (offline, DNS, connection refused, timeout). */
export class NetworkError extends Error {
  constructor(message = "Network request failed") {
    super(message);
    this.name = "NetworkError";
  }
}

/** The server answered 2xx but the body was not the JSON we expected. */
export class MalformedResponseError extends Error {
  constructor(message = "Malformed response") {
    super(message);
    this.name = "MalformedResponseError";
  }
}

export class SessionExpiredError extends ApiError {
  constructor() {
    super("Session expired", 401);
    this.name = "SessionExpiredError";
  }
}

export async function readSession(): Promise<SessionTokens | null> {
  const serialized = await SecureStore.getItemAsync(SESSION_KEY);
  if (!serialized) return null;
  try {
    const value: unknown = JSON.parse(serialized);
    if (
      typeof value === "object" &&
      value !== null &&
      "sessionId" in value &&
      "accessToken" in value &&
      "refreshToken" in value &&
      "accessExpiresAt" in value &&
      "refreshExpiresAt" in value &&
      typeof value.sessionId === "string" &&
      typeof value.accessToken === "string" &&
      typeof value.refreshToken === "string" &&
      typeof value.accessExpiresAt === "string" &&
      typeof value.refreshExpiresAt === "string"
    ) {
      return value as SessionTokens;
    }
    await clearSession();
    return null;
  } catch {
    await clearSession();
    return null;
  }
}

export async function saveSession(tokens: SessionTokens): Promise<void> {
  await SecureStore.setItemAsync(SESSION_KEY, JSON.stringify(tokens));
}

export async function clearSession(): Promise<void> {
  await SecureStore.deleteItemAsync(SESSION_KEY);
}

function parseFieldErrors(value: unknown): FieldError[] {
  if (!Array.isArray(value)) return [];
  const result: FieldError[] = [];
  for (const item of value) {
    if (typeof item !== "object" || item === null) continue;
    const field: unknown = (item as { field?: unknown }).field;
    const code: unknown = (item as { code?: unknown }).code;
    if (typeof field !== "string") continue;
    result.push({
      field,
      code: typeof code === "string" && FIELD_ERROR_CODES.includes(code) ? (code as FieldErrorCode) : "INVALID",
    });
  }
  return result;
}

function retryAfterFrom(response: Response): number | undefined {
  const header = response.headers.get("retry-after");
  if (!header) return undefined;
  const seconds = Number.parseInt(header, 10);
  return Number.isFinite(seconds) && seconds > 0 ? seconds : undefined;
}

/** Exported for tests. Turns a non-2xx response into an ApiError; a broken error body still yields one. */
export async function errorFrom(response: Response): Promise<ApiError> {
  let detail = `Request failed (${response.status})`;
  let code: string | undefined;
  let fieldErrors: FieldError[] = [];
  // Matches application/json and application/problem+json.
  if (response.headers.get("content-type")?.includes("json")) {
    try {
      const body = (await response.json()) as { detail?: unknown; title?: unknown; code?: unknown; fieldErrors?: unknown };
      if (typeof body.detail === "string") detail = body.detail;
      else if (typeof body.title === "string") detail = body.title;
      if (typeof body.code === "string") code = body.code;
      fieldErrors = parseFieldErrors(body.fieldErrors);
    } catch {
      // An unreadable error body still is an error with this status.
    }
  }
  return new ApiError(detail, response.status, code, fieldErrors, retryAfterFrom(response));
}

/** fetch() rejects only when the request could not be sent or answered (no connection). */
/** The language the user picked in the app. Every request names it in `Accept-Language` (spec: the API follows the app language). */
let apiLocale: string | null = null;

export function setApiLocale(locale: string | null): void {
  apiLocale = locale;
}

async function send(url: string, init?: RequestInit): Promise<Response> {
  try {
    const headers = apiLocale ? { ...(init?.headers as Record<string, string> | undefined), "Accept-Language": apiLocale } : init?.headers;
    return await fetch(url, headers ? { ...init, headers } : init);
  } catch (error) {
    throw new NetworkError(error instanceof Error ? error.message : undefined);
  }
}

async function readJson<T>(response: Response): Promise<T> {
  try {
    return (await response.json()) as T;
  } catch {
    throw new MalformedResponseError();
  }
}

async function publicRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await send(`${API_URL}${path}`, init);
  if (!response.ok) throw await errorFrom(response);
  if (response.status === 204) return undefined as T;
  return readJson<T>(response);
}

async function refreshSession(refreshToken: string): Promise<SessionTokens> {
  const response = await send(`${API_URL}/v1/auth/refresh`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refreshToken }),
  });
  if (!response.ok) {
    await clearSession();
    throw new SessionExpiredError();
  }
  const tokens = await readJson<SessionTokens>(response);
  await saveSession(tokens);
  return tokens;
}

/** Sends with the access token (refreshing once on 401) and returns the successful response, whatever its body. */
async function authorizedResponse(path: string, init?: RequestInit): Promise<Response> {
  const session = await readSession();
  if (!session) throw new SessionExpiredError();

  const sendWith = (accessToken: string) =>
    send(`${API_URL}${path}`, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        ...init?.headers,
        Authorization: `Bearer ${accessToken}`,
      },
    });

  let response = await sendWith(session.accessToken);
  if (response.status === 401) {
    const refreshed = await refreshSession(session.refreshToken);
    response = await sendWith(refreshed.accessToken);
    if (response.status === 401) {
      await clearSession();
      throw new SessionExpiredError();
    }
  }
  if (!response.ok) throw await errorFrom(response);
  return response;
}

async function authorizedRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await authorizedResponse(path, init);
  if (response.status === 204) return undefined as T;
  return readJson<T>(response);
}

export type Country = { code: string; name: string; launch: boolean };
export type CatalogCity = { id: string; countryCode: string; name: string; nameEn: string };

export async function fetchCountries(locale: string): Promise<Country[]> {
  return publicRequest(`/v1/countries?locale=${encodeURIComponent(locale)}`);
}

export async function fetchCities(countryCode: string, locale: string, query = "", limit = 50): Promise<CatalogCity[]> {
  const params = new URLSearchParams({ locale, limit: String(limit) });
  if (query.trim()) params.set("query", query.trim());
  return publicRequest(`/v1/countries/${encodeURIComponent(countryCode)}/cities?${params.toString()}`);
}

export async function fetchActivities(locale: string): Promise<Activity[]> {
  return publicRequest(`/v1/activities?locale=${encodeURIComponent(locale)}`);
}

export async function searchPlayers(
  query: string,
  activitySlug?: string,
): Promise<PublicPlayer[]> {
  const params = new URLSearchParams({ q: query });
  if (activitySlug) params.set("activity", activitySlug);
  return authorizedRequest<PublicPlayer[]>(`/v1/players/search?${params.toString()}`);
}

export async function searchDiscoveries(
  query: string,
  locale: string,
  type?: SearchResult["type"],
  activitySlug?: string,
  city?: string,
  mode?: IndividualAvailabilityMode,
): Promise<SearchResult[]> {
  const params = new URLSearchParams({ q: query, locale });
  if (type) params.set("type", type);
  if (activitySlug) params.set("activity", activitySlug);
  if (city?.trim()) params.set("city", city.trim());
  if (mode) params.set("mode", mode);
  return authorizedRequest<SearchResult[]>(`/v1/search?${params.toString()}`);
}

export async function sendFriendRequest(userId: string): Promise<FriendRequest> {
  return authorizedRequest<FriendRequest>("/v1/friends/requests", {
    method: "POST",
    body: JSON.stringify({ userId }),
  });
}

export async function listFriendRequests(): Promise<FriendRequest[]> {
  return authorizedRequest<FriendRequest[]>("/v1/friends/requests");
}

export async function listFriends(): Promise<SocialUser[]> {
  return authorizedRequest<SocialUser[]>("/v1/friends");
}

export async function listBlockedUsers(): Promise<SocialUser[]> {
  return authorizedRequest<SocialUser[]>("/v1/blocks");
}

export async function acceptFriendRequest(userId: string): Promise<void> {
  await authorizedRequest<void>(`/v1/friends/${encodeURIComponent(userId)}/accept`, {
    method: "POST",
  });
}

export async function declineFriendRequest(userId: string): Promise<void> {
  await authorizedRequest<void>(`/v1/friends/${encodeURIComponent(userId)}/decline`, {
    method: "POST",
  });
}

export async function cancelFriendRequest(userId: string): Promise<void> {
  await authorizedRequest<void>(`/v1/friends/requests/${encodeURIComponent(userId)}`, {
    method: "DELETE",
  });
}

export async function removeFriend(userId: string): Promise<void> {
  await authorizedRequest<void>(`/v1/friends/${encodeURIComponent(userId)}`, {
    method: "DELETE",
  });
}

export async function blockUser(userId: string): Promise<void> {
  await authorizedRequest<void>("/v1/blocks", {
    method: "POST",
    body: JSON.stringify({ userId }),
  });
}

export async function unblockUser(userId: string): Promise<void> {
  await authorizedRequest<void>(`/v1/blocks/${encodeURIComponent(userId)}`, {
    method: "DELETE",
  });
}

export async function listAvailability(activitySlug?: string): Promise<AvailabilityPost[]> {
  const query = activitySlug ? `?activity=${encodeURIComponent(activitySlug)}` : "";
  return authorizedRequest<AvailabilityPost[]>(`/v1/availability${query}`);
}

export async function listAvailabilityMatches(activitySlug?: string): Promise<AvailabilityMatch[]> {
  const query = activitySlug ? `?activity=${encodeURIComponent(activitySlug)}` : "";
  return authorizedRequest<AvailabilityMatch[]>(`/v1/availability/matches${query}`);
}

export async function createAvailability(input: {
  activitySlug: string;
  mode: AvailabilityPost["mode"];
  message: string;
  visibility: AvailabilityPost["visibility"];
  expiresAt: string;
  availableFrom: string;
  availableUntil: string;
  platform: string | null;
}): Promise<AvailabilityPost> {
  return authorizedRequest<AvailabilityPost>("/v1/availability", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function closeAvailability(id: string): Promise<AvailabilityPost> {
  return authorizedRequest<AvailabilityPost>(`/v1/availability/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify({ status: "CLOSED" }),
  });
}

export async function listAvailabilityInvitations(): Promise<AvailabilityInvitation[]> {
  return authorizedRequest<AvailabilityInvitation[]>("/v1/availability/invitations");
}

export async function inviteToAvailability(
  availabilityId: string,
  userId: string,
): Promise<AvailabilityInvitation> {
  return authorizedRequest<AvailabilityInvitation>(
    `/v1/availability/${encodeURIComponent(availabilityId)}/invite`,
    {
      method: "POST",
      body: JSON.stringify({ userId }),
    },
  );
}

export async function respondToAvailabilityInvitation(
  invitationId: string,
  response: "accept" | "decline",
): Promise<void> {
  await authorizedRequest<void>(
    `/v1/availability/invitations/${encodeURIComponent(invitationId)}/${response}`,
    { method: "POST" },
  );
}

export async function cancelAvailabilityInvitation(invitationId: string): Promise<void> {
  await authorizedRequest<void>(
    `/v1/availability/invitations/${encodeURIComponent(invitationId)}/cancel`,
    { method: "POST" },
  );
}

export type MatchListFilters = {
  activitySlug?: string;
  query?: string;
  /** Canonical city name (contract section 3). */
  city?: string;
  /** ISO-8601 instants. */
  from?: string;
  to?: string;
  openOnly?: boolean;
};

/** GET /v1/matches, ordered by start time (contract section 3). */
export async function listMatches(filters: MatchListFilters = {}): Promise<Match[]> {
  const params = new URLSearchParams();
  if (filters.activitySlug) params.set("activity", filters.activitySlug);
  if (filters.query?.trim()) params.set("q", filters.query.trim());
  if (filters.city?.trim()) params.set("city", filters.city.trim());
  if (filters.from) params.set("from", filters.from);
  if (filters.to) params.set("to", filters.to);
  if (filters.openOnly) params.set("openOnly", "true");
  const query = params.toString();
  return authorizedRequest<Match[]>(`/v1/matches${query ? `?${query}` : ""}`);
}

export async function getMatch(matchId: string): Promise<Match> {
  return authorizedRequest<Match>(`/v1/matches/${encodeURIComponent(matchId)}`);
}

export type MatchCreateInput = {
  activitySlug: string;
  title: string;
  description?: string;
  startAt: string;
  endAt: string;
  maxPlayers: number;
  city?: string;
  place?: string;
  venueId?: string;
  format?: string;
};

export async function createMatch(input: MatchCreateInput): Promise<Match> {
  return authorizedRequest<Match>("/v1/matches", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function listMatchParticipants(matchId: string): Promise<MatchParticipant[]> {
  return authorizedRequest<MatchParticipant[]>(
    `/v1/matches/${encodeURIComponent(matchId)}/participants`,
  );
}

export async function checkInMatchParticipant(matchId: string, participantId: string): Promise<void> {
  await authorizedRequest<void>(
    `/v1/matches/${encodeURIComponent(matchId)}/participants/${encodeURIComponent(participantId)}/check-in`,
    { method: "POST" },
  );
}

export async function joinMatch(matchId: string): Promise<Match> {
  return authorizedRequest<Match>(`/v1/matches/${encodeURIComponent(matchId)}/join`, {
    method: "POST",
  });
}

export async function waitlistForMatch(matchId: string): Promise<Match> {
  return authorizedRequest<Match>(`/v1/matches/${encodeURIComponent(matchId)}/waitlist`, {
    method: "POST",
  });
}

export async function leaveMatch(matchId: string): Promise<Match> {
  return authorizedRequest<Match>(`/v1/matches/${encodeURIComponent(matchId)}/leave`, {
    method: "POST",
  });
}

export async function acceptWaitlistOffer(matchId: string): Promise<Match> {
  return authorizedRequest<Match>(`/v1/matches/${encodeURIComponent(matchId)}/accept-offer`, {
    method: "POST",
  });
}

export async function declineWaitlistOffer(matchId: string): Promise<Match> {
  return authorizedRequest<Match>(`/v1/matches/${encodeURIComponent(matchId)}/decline-offer`, {
    method: "POST",
  });
}

export async function cancelMatch(matchId: string): Promise<void> {
  await authorizedRequest<void>(`/v1/matches/${encodeURIComponent(matchId)}/cancel`, {
    method: "POST",
  });
}

export async function submitCasualMatchResult(
  matchId: string,
  resultText: string,
): Promise<CasualMatchResult> {
  return authorizedRequest<CasualMatchResult>(
    `/v1/matches/${encodeURIComponent(matchId)}/result`,
    { method: "POST", body: JSON.stringify({ resultText }) },
  );
}

export async function listMatchInvitations(): Promise<MatchInvitation[]> {
  return authorizedRequest<MatchInvitation[]>("/v1/matches/invitations");
}

export async function inviteToMatch(matchId: string, userId: string): Promise<MatchInvitation> {
  return authorizedRequest<MatchInvitation>(
    `/v1/matches/${encodeURIComponent(matchId)}/invitations`,
    { method: "POST", body: JSON.stringify({ userId }) },
  );
}

export async function respondToMatchInvitation(
  invitationId: string,
  response: "accept" | "decline",
): Promise<void> {
  await authorizedRequest<void>(
    `/v1/matches/invitations/${encodeURIComponent(invitationId)}/${response}`,
    { method: "POST" },
  );
}

export async function cancelMatchInvitation(invitationId: string): Promise<void> {
  await authorizedRequest<void>(
    `/v1/matches/invitations/${encodeURIComponent(invitationId)}/cancel`,
    { method: "POST" },
  );
}

export async function listCasualSquads(
  activitySlug?: string,
  query?: string,
  locale: "sq" | "mk" | "en" = "sq",
): Promise<CasualSquad[]> {
  const params = new URLSearchParams({ locale });
  if (activitySlug) params.set("activity", activitySlug);
  if (query?.trim()) params.set("q", query.trim());
  return authorizedRequest<CasualSquad[]>(`/v1/casual-squads?${params.toString()}`);
}

export async function createCasualSquad(input: {
  activitySlug: string;
  formatCode: string;
  name: string;
  description: string;
  maxMembers: number;
}): Promise<CasualSquad> {
  return authorizedRequest<CasualSquad>("/v1/casual-squads", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function joinCasualSquad(squadId: string): Promise<CasualSquad> {
  return authorizedRequest<CasualSquad>(`/v1/casual-squads/${encodeURIComponent(squadId)}/join`, {
    method: "POST",
  });
}

export async function leaveCasualSquad(squadId: string): Promise<void> {
  return authorizedRequest<void>(`/v1/casual-squads/${encodeURIComponent(squadId)}/leave`, {
    method: "POST",
  });
}

export async function cancelCasualSquad(squadId: string): Promise<void> {
  await authorizedRequest<void>(`/v1/casual-squads/${encodeURIComponent(squadId)}/cancel`, {
    method: "POST",
  });
}

export async function listOfficialTeams(
  activitySlug?: string,
  query?: string,
  locale: "sq" | "mk" | "en" = "sq",
): Promise<OfficialTeam[]> {
  const params = new URLSearchParams({ locale });
  if (activitySlug) params.set("activity", activitySlug);
  if (query?.trim()) params.set("q", query.trim());
  return authorizedRequest<OfficialTeam[]>(`/v1/teams?${params.toString()}`);
}

export async function createOfficialTeam(input: {
  activitySlug: string;
  name: string;
  description: string;
  cityId?: string;
  recruiting?: boolean;
}): Promise<OfficialTeam> {
  return authorizedRequest<OfficialTeam>("/v1/teams", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export type TeamCreatorIneligibleReason = "EMAIL_NOT_VERIFIED" | "TEAM_CREATOR_LICENCE_REQUIRED" | "NO_ACTIVITY_ON_PROFILE";

export type TeamCreatorEligibility = {
  eligible: boolean;
  reasons: TeamCreatorIneligibleReason[];
  /** Profile sports the user may create a team for (empty when not eligible). */
  activitySlugs: string[];
};

/** Contract section 2: may the caller create an official team, and if not, why. */
export async function getTeamCreatorEligibility(activitySlug?: string): Promise<TeamCreatorEligibility> {
  const query = activitySlug ? `?activity=${encodeURIComponent(activitySlug)}` : "";
  const value = await authorizedRequest<Partial<TeamCreatorEligibility>>(`/v1/teams/creator-eligibility${query}`);
  return {
    eligible: value.eligible === true,
    reasons: Array.isArray(value.reasons) ? value.reasons : [],
    activitySlugs: Array.isArray(value.activitySlugs) ? value.activitySlugs : [],
  };
}

export async function leaveOfficialTeam(teamId: string): Promise<void> {
  await authorizedRequest<void>(`/v1/teams/${encodeURIComponent(teamId)}/leave`, { method: "POST" });
}

export async function archiveOfficialTeam(teamId: string): Promise<void> {
  await authorizedRequest<void>(`/v1/teams/${encodeURIComponent(teamId)}`, {
    method: "DELETE",
  });
}

export async function listOfficialTeamInvitations(): Promise<OfficialTeamInvitation[]> {
  return authorizedRequest<OfficialTeamInvitation[]>("/v1/teams/invitations");
}

export async function inviteToOfficialTeam(teamId: string, userId: string): Promise<OfficialTeamInvitation> {
  return authorizedRequest<OfficialTeamInvitation>(`/v1/teams/${encodeURIComponent(teamId)}/invitations`, {
    method: "POST",
    body: JSON.stringify({ userId }),
  });
}

export async function respondToOfficialTeamInvitation(
  invitationId: string,
  response: "accept" | "decline",
): Promise<void> {
  await authorizedRequest<void>(
    `/v1/teams/invitations/${encodeURIComponent(invitationId)}/${response}`,
    { method: "POST" },
  );
}

export async function cancelOfficialTeamInvitation(invitationId: string): Promise<void> {
  await authorizedRequest<void>(
    `/v1/teams/invitations/${encodeURIComponent(invitationId)}/cancel`,
    { method: "POST" },
  );
}

export async function listOfficialTeamMembers(teamId: string): Promise<OfficialTeamMember[]> {
  return authorizedRequest<OfficialTeamMember[]>(
    `/v1/teams/${encodeURIComponent(teamId)}/members`,
  );
}

export async function removeOfficialTeamMember(teamId: string, memberId: string): Promise<void> {
  await authorizedRequest<void>(
    `/v1/teams/${encodeURIComponent(teamId)}/members/${encodeURIComponent(memberId)}`,
    { method: "DELETE" },
  );
}

export async function listTeamMatches(): Promise<TeamMatch[]> {
  return authorizedRequest<TeamMatch[]>("/v1/team-matches");
}

export async function getTeamMatch(matchId: string): Promise<TeamMatch> {
  return authorizedRequest<TeamMatch>(`/v1/team-matches/${encodeURIComponent(matchId)}`);
}

export async function challengeTeam(input: {
  homeTeamId: string;
  awayTeamId: string;
  startAt: string;
  endAt: string;
  location?: string;
  message?: string;
}): Promise<TeamMatch> {
  return authorizedRequest<TeamMatch>("/v1/team-matches", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function respondToTeamMatch(
  matchId: string,
  response: "accept" | "decline" | "cancel",
): Promise<TeamMatch> {
  return authorizedRequest<TeamMatch>(`/v1/team-matches/${encodeURIComponent(matchId)}/${response}`, {
    method: "POST",
  });
}

export async function assignTeamMatchReferee(matchId: string, userId: string): Promise<TeamMatch> {
  return authorizedRequest<TeamMatch>(`/v1/team-matches/${encodeURIComponent(matchId)}/referee`, {
    method: "PUT",
    body: JSON.stringify({ userId }),
  });
}

export async function issueCheckInToken(matchId: string): Promise<CheckInToken> {
  return authorizedRequest<CheckInToken>(`/v1/team-matches/${encodeURIComponent(matchId)}/check-in-token`, {
    method: "POST",
  });
}

export async function checkInWithQr(matchId: string, token: string): Promise<TeamMatchRosterEntry> {
  return authorizedRequest<TeamMatchRosterEntry>(`/v1/team-matches/${encodeURIComponent(matchId)}/check-in/qr`, {
    method: "POST",
    body: JSON.stringify({ token }),
  });
}

export async function refereeCheckIn(matchId: string, userId: string): Promise<TeamMatchRosterEntry> {
  return authorizedRequest<TeamMatchRosterEntry>(
    `/v1/team-matches/${encodeURIComponent(matchId)}/roster/${encodeURIComponent(userId)}/check-in`,
    { method: "POST" },
  );
}

export async function reportNoShow(matchId: string, userId: string, note?: string): Promise<NoShowReport> {
  return authorizedRequest<NoShowReport>(`/v1/team-matches/${encodeURIComponent(matchId)}/no-show-reports`, {
    method: "POST",
    body: JSON.stringify({ userId, note: note?.trim() || null }),
  });
}

export async function searchVenues(filters: {
  query?: string;
  activitySlug?: string;
  city?: string;
  page?: number;
  size?: number;
}): Promise<VenuePage> {
  const params = new URLSearchParams();
  if (filters.query?.trim()) params.set("q", filters.query.trim());
  if (filters.activitySlug) params.set("activity", filters.activitySlug);
  if (filters.city?.trim()) params.set("city", filters.city.trim());
  params.set("page", String(filters.page ?? 0));
  params.set("size", String(filters.size ?? 20));
  return authorizedRequest<VenuePage>(`/v1/venues?${params.toString()}`);
}

export async function listTeamAvailability(filters: {
  locale: "sq" | "mk" | "en";
  activitySlug?: string;
  city?: string;
  mode?: TeamAvailabilityMode;
  teamId?: string;
}): Promise<TeamAvailability[]> {
  const params = new URLSearchParams({ locale: filters.locale });
  if (filters.activitySlug) params.set("activity", filters.activitySlug);
  if (filters.city?.trim()) params.set("city", filters.city.trim());
  if (filters.mode) params.set("mode", filters.mode);
  if (filters.teamId) params.set("team", filters.teamId);
  return authorizedRequest<TeamAvailability[]>(`/v1/teams/availability?${params.toString()}`);
}

export async function createTeamAvailability(
  teamId: string,
  input: {
    mode: TeamAvailabilityMode;
    city?: string;
    message?: string;
    expiresAt: string;
  },
): Promise<TeamAvailability> {
  return authorizedRequest<TeamAvailability>(`/v1/teams/${encodeURIComponent(teamId)}/availability`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function updateTeamAvailability(
  availabilityId: string,
  input: {
    mode?: TeamAvailabilityMode;
    city?: string;
    message?: string;
    expiresAt?: string;
    status?: "OPEN" | "CLOSED";
  },
): Promise<TeamAvailability> {
  return authorizedRequest<TeamAvailability>(
    `/v1/teams/availability/${encodeURIComponent(availabilityId)}`,
    { method: "PATCH", body: JSON.stringify(input) },
  );
}

export async function register(input: {
  email: string;
  password: string;
  username: string;
  displayName: string;
  locale: string;
  ageConfirmed: boolean;
  dateOfBirth?: string;
}): Promise<{ userId: string; email: string; verificationRequired: boolean; debugVerificationCode?: string }> {
  return publicRequest("/v1/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
}

export async function verifyEmail(email: string, code: string): Promise<void> {
  await publicRequest("/v1/auth/verify-email", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, code }),
  });
}

/** Sends a new email verification code (the previous one stops working). */
export async function resendVerification(email: string): Promise<{ accepted: boolean; debugVerificationCode?: string }> {
  return publicRequest("/v1/auth/resend-verification", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email }),
  });
}

export async function requestPasswordReset(
  email: string,
): Promise<{ accepted: boolean; debugVerificationCode?: string }> {
  return publicRequest("/v1/auth/forgot-password", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email }),
  });
}

export async function resetPassword(
  email: string,
  code: string,
  newPassword: string,
): Promise<void> {
  const response = await send(`${API_URL}/v1/auth/reset-password`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, code, newPassword }),
  });
  if (!response.ok) throw await errorFrom(response);
}

export async function login(email: string, password: string): Promise<void> {
  const tokens = await publicRequest<SessionTokens>("/v1/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  await saveSession(tokens);
}

export async function getMyProfile(): Promise<Profile> {
  return authorizedRequest("/v1/me/profile");
}

export async function updateMyProfile(
  input: Partial<Pick<Profile, "displayName" | "city" | "bio" | "locale" | "visibility" | "countryCode" | "cityId" | "showFlag">>,
): Promise<Profile> {
  return authorizedRequest("/v1/me/profile", {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export type ProfileDetails = {
  languages: string[];
  interests: string[];
  trainingFrequency: string | null;
  playFrequency: string | null;
  playStyle: string | null;
  preferredDays: string[];
  preferredTimes: string[];
  fieldPrivacy: Record<string, "PUBLIC" | "FRIENDS" | "PRIVATE">;
  activityPreferences: { activitySlug: string; skillLevel?: string | null; experienceYears?: number | null; positions?: string[] }[];
};
export type ProfileCompletion = { percent: number; items: { key: string; weight: number; done: boolean }[] };

export async function fetchMyProfileDetails(): Promise<ProfileDetails> {
  return authorizedRequest("/v1/me/profile/details");
}

export async function updateMyProfileDetails(input: Partial<ProfileDetails>): Promise<ProfileDetails> {
  return authorizedRequest("/v1/me/profile/details", { method: "PATCH", body: JSON.stringify(input) });
}

export async function fetchProfileCompletion(): Promise<ProfileCompletion> {
  return authorizedRequest("/v1/me/profile/completion");
}

export type PublicProfile = {
  id: string;
  username: string;
  displayName: string;
  city: string | null;
  countryCode: string | null;
  bio: string | null;
  relationship: "SELF" | "NONE" | "FRIENDS" | "REQUEST_SENT" | "REQUEST_RECEIVED";
  activitySlugs: string[];
  activityRanks: { activitySlug: string; rankCode: string }[];
  details: ProfileDetails;
};

export async function fetchPlayerProfile(playerId: string): Promise<PublicProfile> {
  return authorizedRequest(`/v1/players/${encodeURIComponent(playerId)}`);
}

export type ReadyToPlay = {
  active: boolean;
  availabilityId: string | null;
  activitySlug: string | null;
  expiresAt: string | null;
  allowedDurationMinutes: number[];
  defaultDurationMinutes: number;
};
export type FriendReady = { userId: string; username: string; displayName: string; activitySlug: string; expiresAt: string };

export async function fetchReadyToPlay(): Promise<ReadyToPlay> {
  return authorizedRequest("/v1/availability/ready");
}

export async function startReadyToPlay(durationMinutes?: number): Promise<ReadyToPlay> {
  return authorizedRequest("/v1/availability/ready", { method: "PUT", body: JSON.stringify(durationMinutes ? { durationMinutes } : {}) });
}

export async function stopReadyToPlay(): Promise<ReadyToPlay> {
  return authorizedRequest("/v1/availability/ready", { method: "DELETE" });
}

export async function fetchFriendsReady(): Promise<FriendReady[]> {
  return authorizedRequest("/v1/availability/ready/friends");
}

export type XpEntry = { rank: number; userId: string; username: string; displayName: string; xp: number; you: boolean };
export type XpBoard = { scope: string; window: string; activity: string | null; podium: boolean; entries: XpEntry[]; me: XpEntry | null };

export async function fetchXpLeaderboard(scope: string, window: string, activity?: string): Promise<XpBoard> {
  const params = new URLSearchParams({ scope, window });
  if (activity) params.set("activity", activity);
  return authorizedRequest(`/v1/xp/leaderboard?${params.toString()}`);
}

export type ChatMessage = { id: string; conversationId: string; senderId: string; senderName: string; body: string; clientId: string; createdAt: string };
export type Conversation = {
  id: string; kind: "DIRECT" | "MATCH" | "TEAM"; title: string; matchId: string | null; teamId: string | null;
  otherUserId: string | null; muted: boolean; unread: number; last: ChatMessage | null;
};

export async function listConversations(kind?: string): Promise<Conversation[]> {
  return authorizedRequest(`/v1/conversations${kind ? `?kind=${encodeURIComponent(kind)}` : ""}`);
}
export async function openConversation(input: { kind: "DIRECT" | "MATCH" | "TEAM"; userId?: string; matchId?: string; teamId?: string }): Promise<Conversation> {
  return authorizedRequest("/v1/conversations", { method: "POST", body: JSON.stringify(input) });
}
export async function listMessages(conversationId: string, before?: string): Promise<ChatMessage[]> {
  return authorizedRequest(`/v1/conversations/${conversationId}/messages${before ? `?before=${encodeURIComponent(before)}` : ""}`);
}
export async function sendChatMessage(conversationId: string, body: string, clientId: string): Promise<ChatMessage> {
  return authorizedRequest(`/v1/conversations/${conversationId}/messages`, { method: "POST", body: JSON.stringify({ body, clientId }) });
}
export async function markConversationRead(conversationId: string): Promise<void> {
  await authorizedRequest<void>(`/v1/conversations/${conversationId}/read`, { method: "POST" });
}
export async function muteConversation(conversationId: string, muted: boolean): Promise<void> {
  await authorizedRequest<void>(`/v1/conversations/${conversationId}/mute`, { method: "PUT", body: JSON.stringify({ muted }) });
}

export type MessageSocket = { subscribe: (conversationId: string) => void; close: () => void };

/**
 * Live messages. Authenticates with the stored access token as the first frame, re-subscribes after a reconnect
 * (backing off 1 s to 15 s) and reports the connection state so the screen can say when it is offline. History always
 * comes from REST, so a missed frame is repaired by the next load.
 */
export function openMessageSocket(handlers: { onMessage: (message: ChatMessage) => void; onState: (online: boolean) => void }): MessageSocket {
  const subscribed = new Set<string>();
  let socket: WebSocket | null = null;
  let closed = false;
  let delay = 1000;
  let ready = false;

  const connect = async () => {
    if (closed) return;
    const session = await readSession();
    if (!session) return;
    const ws = new WebSocket(`${API_URL.replace(/^http/, "ws")}/v1/ws`);
    socket = ws;
    ws.onopen = () => ws.send(JSON.stringify({ type: "auth", token: session.accessToken }));
    ws.onmessage = (event) => {
      try {
        const frame = JSON.parse(String(event.data)) as { type: string; message?: ChatMessage };
        if (frame.type === "ready") {
          ready = true;
          delay = 1000;
          handlers.onState(true);
          subscribed.forEach((id) => ws.send(JSON.stringify({ type: "subscribe", conversationId: id })));
        } else if (frame.type === "message" && frame.message) {
          handlers.onMessage(frame.message);
        }
      } catch {
        // Ignore a malformed frame; REST repairs any gap.
      }
    };
    ws.onclose = () => {
      ready = false;
      handlers.onState(false);
      if (!closed) {
        setTimeout(() => void connect(), delay);
        delay = Math.min(delay * 2, 15000);
      }
    };
    ws.onerror = () => ws.close();
  };
  void connect();
  return {
    subscribe(id) {
      subscribed.add(id);
      if (ready && socket) socket.send(JSON.stringify({ type: "subscribe", conversationId: id }));
    },
    close() {
      closed = true;
      socket?.close();
    },
  };
}

export type AppNotification = { id: string; kind: "MESSAGE" | "FRIEND_REQUEST" | "FRIEND_ACCEPTED"; category: string; actorName: string | null; deepLink: string; createdAt: string; read: boolean };
export type NotificationPreferences = { messages: boolean; social: boolean; matches: boolean; quietStartHour: number | null; quietEndHour: number | null };

export async function fetchNotifications(): Promise<{ unread: number; items: AppNotification[] }> {
  return authorizedRequest("/v1/notifications");
}
export async function markNotificationRead(id: string): Promise<void> {
  await authorizedRequest<void>(`/v1/notifications/${id}/read`, { method: "POST" });
}
export async function markAllNotificationsRead(): Promise<void> {
  await authorizedRequest<void>("/v1/notifications/read-all", { method: "POST" });
}
export async function fetchNotificationPreferences(): Promise<NotificationPreferences> {
  return authorizedRequest("/v1/me/notification-preferences");
}
export async function saveNotificationPreferences(input: NotificationPreferences): Promise<NotificationPreferences> {
  return authorizedRequest("/v1/me/notification-preferences", { method: "PUT", body: JSON.stringify(input) });
}

export async function updateMyActivities(activitySlugs: string[]): Promise<Profile> {
  return authorizedRequest("/v1/me/activities", {
    method: "PUT",
    body: JSON.stringify({ activitySlugs }),
  });
}

export async function logout(): Promise<void> {
  await authorizedRequest<void>("/v1/auth/logout", { method: "POST" });
  await clearSession();
}

/* Tournaments, ranked results, disputes and ratings (T04, AC-14 to AC-17). */

export type TournamentFormat = "KNOCKOUT" | "GROUPS_KNOCKOUT";
export type TournamentStatus = "REGISTRATION" | "GROUP_STAGE" | "KNOCKOUT" | "COMPLETED" | "CANCELLED";
export type FixtureStage = "GROUP" | "KNOCKOUT";
export type FixtureStatus = "WAITING" | "READY" | "COMPLETED" | "BYE";
export type ResultStatus = "SUBMITTED" | "DISPUTED" | "VERIFIED";
export type DisputeStatus = "OPEN" | "UNDER_REVIEW" | "RESOLVED" | "REJECTED";
export type FixtureViewerRole = "REFEREE" | "HOME_MANAGER" | "AWAY_MANAGER";

export type TournamentSummary = {
  id: string;
  activitySlug: string;
  name: string;
  format: TournamentFormat;
  status: TournamentStatus;
  teamCount: number;
  organiserUserId: string;
  organiserUsername: string;
  championTeamName: string | null;
  createdAt: string;
};

export type TournamentTeam = {
  teamId: string;
  name: string;
  seed: number | null;
  groupLabel: string | null;
  rating: number;
};

export type StandingRow = {
  position: number;
  teamId: string;
  teamName: string;
  seed: number;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDifference: number;
  points: number;
  qualifies: boolean;
};

export type GroupStandings = { label: string; rows: StandingRow[] };

export type ResultDispute = {
  id: string;
  status: DisputeStatus;
  reason: string;
  openedByUserId: string;
  reviewerUserId: string | null;
  resolutionNote: string | null;
  openedAt: string;
  closedAt: string | null;
};

export type FixtureResult = {
  id: string;
  status: ResultStatus;
  homeScore: number;
  awayScore: number;
  submittedByUserId: string;
  verifiedByUserId: string | null;
  verifiedAt: string | null;
  dispute: ResultDispute | null;
};

export type TournamentFixture = {
  id: string;
  stage: FixtureStage;
  groupLabel: string | null;
  round: number;
  slot: number;
  homeTeamId: string | null;
  homeTeamName: string | null;
  awayTeamId: string | null;
  awayTeamName: string | null;
  status: FixtureStatus;
  homeScore: number | null;
  awayScore: number | null;
  winnerTeamId: string | null;
  refereeUserId: string | null;
  refereeUsername: string | null;
  result: FixtureResult | null;
  viewerRoles: FixtureViewerRole[];
};

export type Tournament = {
  id: string;
  activitySlug: string;
  name: string;
  format: TournamentFormat;
  groupCount: number;
  advancePerGroup: number;
  status: TournamentStatus;
  organiserUserId: string;
  organiserUsername: string;
  championTeamId: string | null;
  championTeamName: string | null;
  viewerRoles: "ORGANISER"[];
  teams: TournamentTeam[];
  groups: GroupStandings[];
  fixtures: TournamentFixture[];
  createdAt: string;
};

export async function listTournaments(activitySlug?: string): Promise<TournamentSummary[]> {
  const query = activitySlug ? `?activitySlug=${encodeURIComponent(activitySlug)}` : "";
  return authorizedRequest<TournamentSummary[]>(`/v1/tournaments${query}`);
}

export async function getTournament(tournamentId: string): Promise<Tournament> {
  return authorizedRequest<Tournament>(`/v1/tournaments/${encodeURIComponent(tournamentId)}`);
}

export async function createTournament(input: {
  activitySlug: string;
  name: string;
  format: TournamentFormat;
  groupCount?: number;
  advancePerGroup?: number;
}): Promise<Tournament> {
  return authorizedRequest<Tournament>("/v1/tournaments", { method: "POST", body: JSON.stringify(input) });
}

export async function registerTournamentTeam(tournamentId: string, teamId: string): Promise<Tournament> {
  return authorizedRequest<Tournament>(`/v1/tournaments/${encodeURIComponent(tournamentId)}/teams`, {
    method: "POST",
    body: JSON.stringify({ teamId }),
  });
}

export async function startTournament(tournamentId: string): Promise<Tournament> {
  return authorizedRequest<Tournament>(`/v1/tournaments/${encodeURIComponent(tournamentId)}/start`, {
    method: "POST",
  });
}

function fixturePath(tournamentId: string, fixtureId: string, suffix: string): string {
  return `/v1/tournaments/${encodeURIComponent(tournamentId)}/fixtures/${encodeURIComponent(fixtureId)}${suffix}`;
}

export async function assignFixtureReferee(
  tournamentId: string,
  fixtureId: string,
  userId: string,
): Promise<TournamentFixture> {
  return authorizedRequest<TournamentFixture>(fixturePath(tournamentId, fixtureId, "/referee"), {
    method: "PUT",
    body: JSON.stringify({ userId }),
  });
}

export async function submitFixtureResult(
  tournamentId: string,
  fixtureId: string,
  homeScore: number,
  awayScore: number,
): Promise<TournamentFixture> {
  return authorizedRequest<TournamentFixture>(fixturePath(tournamentId, fixtureId, "/result"), {
    method: "POST",
    body: JSON.stringify({ homeScore, awayScore }),
  });
}

export async function confirmFixtureResult(tournamentId: string, fixtureId: string): Promise<TournamentFixture> {
  return authorizedRequest<TournamentFixture>(fixturePath(tournamentId, fixtureId, "/result/confirm"), {
    method: "POST",
  });
}

export async function disputeFixtureResult(
  tournamentId: string,
  fixtureId: string,
  reason: string,
): Promise<TournamentFixture> {
  return authorizedRequest<TournamentFixture>(fixturePath(tournamentId, fixtureId, "/result/dispute"), {
    method: "POST",
    body: JSON.stringify({ reason }),
  });
}

export async function reviewFixtureDispute(tournamentId: string, fixtureId: string): Promise<TournamentFixture> {
  return authorizedRequest<TournamentFixture>(fixturePath(tournamentId, fixtureId, "/result/dispute/review"), {
    method: "POST",
  });
}

export async function resolveFixtureDispute(
  tournamentId: string,
  fixtureId: string,
  homeScore: number,
  awayScore: number,
): Promise<TournamentFixture> {
  return authorizedRequest<TournamentFixture>(fixturePath(tournamentId, fixtureId, "/result/dispute/resolve"), {
    method: "POST",
    body: JSON.stringify({ homeScore, awayScore }),
  });
}

export async function rejectFixtureDispute(tournamentId: string, fixtureId: string): Promise<TournamentFixture> {
  return authorizedRequest<TournamentFixture>(fixturePath(tournamentId, fixtureId, "/result/dispute/reject"), {
    method: "POST",
    body: JSON.stringify({}),
  });
}

/** Steam link status (AC-21). Only the SteamID64 Steam confirmed is stored; no Steam password is ever asked. */
export type SteamLinkStatus = {
  available: boolean;
  linked: boolean;
  steamId: string | null;
  profileUrl: string | null;
  linkedAt: string | null;
};

export type FaceitStatsState = {
  status: "AVAILABLE" | "STALE" | "UNAVAILABLE";
  reason: "NOT_CONFIGURED" | "STEAM_NOT_LINKED" | "NO_DATA" | "PROVIDER_ERROR" | null;
  stats: {
    faceitPlayerId: string | null;
    nickname: string | null;
    skillLevel: number | null;
    elo: number | null;
  } | null;
  fetchedAt: string | null;
};

export async function getSteamLink(): Promise<SteamLinkStatus> {
  return authorizedRequest("/v1/me/steam");
}

/** Starts Steam's official sign-in; open authUrl in a browser auth session that returns to appRedirectUri. */
export async function startSteamLink(appRedirectUri: string): Promise<{ authUrl: string; expiresAt: string }> {
  return authorizedRequest("/v1/me/steam/link", {
    method: "POST",
    body: JSON.stringify({ appRedirectUri }),
  });
}

export async function unlinkSteam(): Promise<void> {
  return authorizedRequest("/v1/me/steam", { method: "DELETE" });
}

export async function getFaceitStats(): Promise<FaceitStatsState> {
  return authorizedRequest("/v1/me/faceit");
}

// ---- Reports, moderation decisions and appeals (AC-19) ----

export type ReportTargetType = "USER" | "POST" | "MATCH" | "TEAM" | "MESSAGE" | "STORY";
export type ReportReason = "SPAM" | "HARASSMENT" | "HATE" | "CHEATING" | "INAPPROPRIATE" | "IMPERSONATION" | "OTHER";
export type ReportStatus = "OPEN" | "UNDER_REVIEW" | "ACTIONED" | "DISMISSED";
export type AppealStatus = "OPEN" | "UPHELD" | "OVERTURNED";

export type Report = {
  id: string;
  targetType: ReportTargetType;
  targetId: string;
  reasonCode: ReportReason;
  details: string | null;
  status: ReportStatus;
  createdAt: string;
  resolvedAt: string | null;
};

export type MyAppeal = {
  id: string;
  message: string;
  status: AppealStatus;
  createdAt: string;
  decidedAt: string | null;
  decisionReason: string | null;
};

export type MyModerationDecision = {
  actionId: string;
  action: "WARN" | "MUTE" | "SUSPEND";
  reason: string;
  occurredAt: string;
  sanctionEndsAt: string | null;
  active: boolean;
  liftedAt: string | null;
  appeal: MyAppeal | null;
};

export type MyModeration = {
  mutedUntil: string | null;
  suspendedUntil: string | null;
  decisions: MyModerationDecision[];
  reports: Report[];
};

export async function createReport(input: {
  targetType: ReportTargetType;
  targetId: string;
  reasonCode: ReportReason;
  details: string | null;
}): Promise<Report> {
  return authorizedRequest("/v1/reports", { method: "POST", body: JSON.stringify(input) });
}

export async function getMyModeration(): Promise<MyModeration> {
  return authorizedRequest("/v1/me/moderation");
}

export async function appealModerationDecision(actionId: string, message: string): Promise<MyAppeal> {
  return authorizedRequest(`/v1/me/moderation/decisions/${encodeURIComponent(actionId)}/appeal`, {
    method: "POST",
    body: JSON.stringify({ message }),
  });
}

// ---- Account deletion (AC-25) ----

export type AccountDeletion = {
  status: "NONE" | "PENDING" | "CANCELLED" | "COMPLETED";
  requestedAt: string | null;
  scheduledFor: string | null;
  cancelledAt: string | null;
};

export async function getAccountDeletion(): Promise<AccountDeletion> {
  return authorizedRequest("/v1/me/account-deletion");
}

export async function requestAccountDeletion(password: string): Promise<AccountDeletion> {
  return authorizedRequest("/v1/me/account-deletion", { method: "POST", body: JSON.stringify({ password }) });
}

export async function cancelAccountDeletion(): Promise<AccountDeletion> {
  return authorizedRequest("/v1/me/account-deletion", { method: "DELETE" });
}

export async function fetchSocialSettings(): Promise<{ friendRequestsOpen: boolean }> {
  return authorizedRequest("/v1/me/social-settings");
}
export async function saveSocialSettings(input: { friendRequestsOpen: boolean }): Promise<{ friendRequestsOpen: boolean }> {
  return authorizedRequest("/v1/me/social-settings", { method: "PUT", body: JSON.stringify(input) });
}

export type PortraitInfo = { assetId: string; width: number; height: number; backgroundRemoved: boolean };

/**
 * Uploads a picked photo (T13). `uri` is a local file from the image picker; the server checks it, strips EXIF and
 * stores a small PNG. Answers 503 SERVICE_UNAVAILABLE until object storage is configured.
 */
export async function uploadPortrait(uri: string, mimeType: "image/png" | "image/jpeg"): Promise<PortraitInfo> {
  let body: Blob;
  try {
    body = await (await fetch(uri)).blob();
  } catch (error) {
    throw new NetworkError(error instanceof Error ? error.message : undefined);
  }
  return authorizedRequest<PortraitInfo>("/v1/me/portrait", { method: "PUT", headers: { "Content-Type": mimeType }, body });
}

export async function deletePortrait(): Promise<void> {
  await authorizedRequest<void>("/v1/me/portrait", { method: "DELETE" });
}

function blobToDataUri(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => (typeof reader.result === "string" ? resolve(reader.result) : reject(new MalformedResponseError()));
    reader.onerror = () => reject(new MalformedResponseError());
    reader.readAsDataURL(blob);
  });
}

/**
 * A player's portrait as a data URI for <Image>, or null when there is none or the viewer may not see it (the
 * server answers 404 for both). Other failures throw.
 */
export async function fetchPortraitDataUri(playerId: string): Promise<string | null> {
  try {
    // no-store: iOS otherwise answers from its URL cache and "Change photo" kept showing the old picture.
    const response = await authorizedResponse(`/v1/players/${encodeURIComponent(playerId)}/portrait`, {
      headers: { Accept: "image/png", "Cache-Control": "no-cache" },
      cache: "no-store",
    });
    return await blobToDataUri(await response.blob());
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

// ---- Photo posts after a match ("stories"), seen by friends for 24 hours ----

export type StoryItem = {
  id: string;
  caption: string | null;
  matchId: string | null;
  matchTitle: string | null;
  width: number;
  height: number;
  createdAt: string;
  expiresAt: string;
  seen: boolean;
};
export type StoryGroup = { userId: string; username: string; displayName: string; you: boolean; allSeen: boolean; stories: StoryItem[] };

export async function listStories(): Promise<StoryGroup[]> {
  return authorizedRequest<StoryGroup[]>("/v1/stories");
}

export async function postStory(
  uri: string,
  mimeType: "image/png" | "image/jpeg",
  options: { caption?: string; matchId?: string } = {},
): Promise<StoryItem> {
  let body: Blob;
  try {
    body = await (await fetch(uri)).blob();
  } catch (error) {
    throw new NetworkError(error instanceof Error ? error.message : undefined);
  }
  const query = new URLSearchParams();
  const caption = options.caption?.trim();
  if (caption) query.set("caption", caption);
  if (options.matchId) query.set("matchId", options.matchId);
  const suffix = query.toString();
  return authorizedRequest<StoryItem>(`/v1/stories${suffix ? `?${suffix}` : ""}`, { method: "POST", headers: { "Content-Type": mimeType }, body });
}

/** The post's picture as a data URI for <Image>; null when it expired or is no longer visible (404). */
export async function fetchStoryImageDataUri(storyId: string): Promise<string | null> {
  try {
    const response = await authorizedResponse(`/v1/stories/${encodeURIComponent(storyId)}/image`, { headers: { Accept: "image/jpeg" } });
    return await blobToDataUri(await response.blob());
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

export async function markStorySeen(storyId: string): Promise<void> {
  await authorizedRequest<void>(`/v1/stories/${encodeURIComponent(storyId)}/seen`, { method: "POST" });
}

export async function deleteStory(storyId: string): Promise<void> {
  await authorizedRequest<void>(`/v1/stories/${encodeURIComponent(storyId)}`, { method: "DELETE" });
}
