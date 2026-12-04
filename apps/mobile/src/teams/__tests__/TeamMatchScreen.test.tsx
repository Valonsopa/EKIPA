import { act, create, type ReactTestInstance, type ReactTestRenderer } from "react-test-renderer";
import { Text } from "react-native";
import { getCopy } from "@ekipa/i18n";
import * as api from "../../api";
import { ApiError, type OfficialTeam, type Profile, type TeamMatch, type TeamMatchRosterEntry } from "../../api";
import { TEAM_MATCH_MINUTES, TeamMatchScreen } from "../TeamMatchScreen";

jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));

jest.mock("expo-camera", () => {
  const { createElement } = jest.requireActual<typeof import("react")>("react");
  return {
    CameraView: (props: object) => createElement("CameraView", props),
    useCameraPermissions: jest.fn(() => [{ granted: true }, jest.fn()]),
  };
});

jest.mock("../../api", () => ({
  ...jest.requireActual("../../api"),
  listTeamMatches: jest.fn(),
  listOfficialTeams: jest.fn(),
  getMyProfile: jest.fn(),
  challengeTeam: jest.fn(),
  respondToTeamMatch: jest.fn(),
  assignTeamMatchReferee: jest.fn(),
  refereeCheckIn: jest.fn(),
  reportNoShow: jest.fn(),
  issueCheckInToken: jest.fn(),
  checkInWithQr: jest.fn(),
  searchPlayers: jest.fn(),
}));

const mocked = {
  listTeamMatches: api.listTeamMatches as jest.MockedFunction<typeof api.listTeamMatches>,
  listOfficialTeams: api.listOfficialTeams as jest.MockedFunction<typeof api.listOfficialTeams>,
  getMyProfile: api.getMyProfile as jest.MockedFunction<typeof api.getMyProfile>,
  challengeTeam: api.challengeTeam as jest.MockedFunction<typeof api.challengeTeam>,
  respondToTeamMatch: api.respondToTeamMatch as jest.MockedFunction<typeof api.respondToTeamMatch>,
  assignTeamMatchReferee: api.assignTeamMatchReferee as jest.MockedFunction<typeof api.assignTeamMatchReferee>,
  refereeCheckIn: api.refereeCheckIn as jest.MockedFunction<typeof api.refereeCheckIn>,
  reportNoShow: api.reportNoShow as jest.MockedFunction<typeof api.reportNoShow>,
  issueCheckInToken: api.issueCheckInToken as jest.MockedFunction<typeof api.issueCheckInToken>,
  searchPlayers: api.searchPlayers as jest.MockedFunction<typeof api.searchPlayers>,
};

const copy = getCopy("en");
const NOW = Date.parse("2026-12-05T17:00:00Z");

function team(overrides: Partial<OfficialTeam>): OfficialTeam {
  return {
    id: "team-home",
    ownerId: "me",
    ownerUsername: "me",
    activitySlug: "football",
    activityName: "Football",
    name: "Skopje Eleven",
    description: null,
    status: "PENDING",
    memberCount: 6,
    viewerStatus: "OWNER",
    createdAt: "2026-12-01T10:00:00Z",
    ...overrides,
  };
}

function player(overrides: Partial<TeamMatchRosterEntry>): TeamMatchRosterEntry {
  return {
    userId: "user-1",
    username: "ardi",
    displayName: "Ardi",
    teamId: "team-home",
    checkedInAt: null,
    checkInMethod: null,
    reportedByViewer: false,
    ...overrides,
  };
}

function match(overrides: Partial<TeamMatch>): TeamMatch {
  return {
    id: "match-1",
    activitySlug: "football",
    homeTeamId: "team-home",
    homeTeamName: "Skopje Eleven",
    awayTeamId: "team-away",
    awayTeamName: "Tetovo United",
    challengedByUserId: "me",
    refereeUserId: null,
    refereeUsername: null,
    startAt: "2026-12-06T17:00:00Z",
    endAt: "2026-12-06T18:30:00Z",
    location: "City park",
    message: "Friendly 5v5",
    status: "PROPOSED",
    rosterLockedAt: null,
    checkInOpensAt: "2026-12-06T16:00:00Z",
    viewerRoles: ["HOME_MANAGER"],
    roster: [],
    createdAt: "2026-12-05T16:00:00Z",
    ...overrides,
  };
}

const lockedRoster: TeamMatchRosterEntry[] = [
  player({ userId: "me", username: "me", displayName: "Me" }),
  player({ userId: "user-2", username: "besa", displayName: "Besa", checkedInAt: "2026-12-05T16:40:00Z", checkInMethod: "QR" }),
  player({ userId: "user-3", username: "goran", displayName: "Goran", teamId: "team-away" }),
];

function flatten(node: ReactTestInstance): string {
  return node.children.map((child) => (typeof child === "string" ? child : flatten(child))).join("");
}

function texts(renderer: ReactTestRenderer): string[] {
  return renderer.root.findAllByType(Text).map(flatten);
}

function buttons(renderer: ReactTestRenderer, label: string, role = "button"): ReactTestInstance[] {
  return renderer.root.findAll(
    (node) =>
      node.props.accessibilityRole === role &&
      typeof node.props.onPress === "function" &&
      node.findAllByType(Text).some((text) => flatten(text) === label),
  );
}

function button(renderer: ReactTestRenderer, label: string, role = "button"): ReactTestInstance {
  const found = buttons(renderer, label, role);
  if (found.length === 0) throw new Error(`No button labelled ${label}`);
  return found[0];
}

async function press(renderer: ReactTestRenderer, label: string, role = "button") {
  await act(async () => {
    button(renderer, label, role).props.onPress();
  });
}

async function render(): Promise<ReactTestRenderer> {
  let renderer: ReactTestRenderer | undefined;
  await act(async () => {
    renderer = create(
      <TeamMatchScreen locale="en" onClose={jest.fn()} onSessionExpired={jest.fn()} now={() => NOW} />,
    );
  });
  if (!renderer) throw new Error("Screen did not render");
  return renderer;
}

describe("TeamMatchScreen", () => {
  beforeEach(() => {
    Object.values(mocked).forEach((mock) => mock.mockReset());
    mocked.getMyProfile.mockResolvedValue({ id: "me" } as Profile);
    mocked.listOfficialTeams.mockResolvedValue([
      team({}),
      team({ id: "team-away", name: "Tetovo United", viewerStatus: "NONE", ownerId: "other" }),
      team({ id: "team-cs", name: "Mouse Masters", activitySlug: "counter-strike-2", viewerStatus: "NONE" }),
    ]);
  });

  it("challenges a team of the same activity with the chosen time and venue", async () => {
    mocked.listTeamMatches.mockResolvedValue([]);
    mocked.challengeTeam.mockResolvedValue(match({}));
    const renderer = await render();

    expect(texts(renderer)).toEqual(expect.arrayContaining([copy.teamMatchChallengeTitle, copy.teamMatchEmpty]));
    expect(buttons(renderer, "Mouse Masters", "radio")).toHaveLength(0);
    // Sending without an opponent says what is missing instead of a dead button.
    await press(renderer, copy.teamMatchSendChallenge);
    expect(mocked.challengeTeam).not.toHaveBeenCalled();
    expect(texts(renderer)).toContain(copy.teamMatchUi.opponentRequired);

    await press(renderer, "Tetovo United", "radio");
    await press(renderer, copy.teamMatchStartSoon, "radio");
    await act(async () => {
      renderer.root.findAllByProps({ accessibilityLabel: copy.teamMatchLocation })[0].props.onChangeText("City park");
    });
    mocked.listTeamMatches.mockResolvedValue([match({})]);
    await press(renderer, copy.teamMatchSendChallenge);

    expect(mocked.challengeTeam).toHaveBeenCalledTimes(1);
    const sent = mocked.challengeTeam.mock.calls[0][0];
    expect(sent).toEqual(expect.objectContaining({ homeTeamId: "team-home", awayTeamId: "team-away", location: "City park" }));
    expect(Date.parse(sent.startAt)).toBe(NOW + 2 * 3_600_000);
    expect(Date.parse(sent.endAt) - Date.parse(sent.startAt)).toBe(TEAM_MATCH_MINUTES * 60_000);
    expect(texts(renderer)).toEqual(
      expect.arrayContaining([
        copy.teamMatchVersus.replace("{home}", "Skopje Eleven").replace("{away}", "Tetovo United"),
        copy.teamMatchStatusProposed,
        copy.teamMatchRosterPending,
      ]),
    );
  });

  it("lets the challenged team accept, which shows the locked roster", async () => {
    mocked.listTeamMatches.mockResolvedValue([match({ viewerRoles: ["AWAY_MANAGER"] })]);
    mocked.respondToTeamMatch.mockResolvedValue(match({ status: "CONFIRMED" }));
    const renderer = await render();
    expect(buttons(renderer, copy.teamMatchDecline)).toHaveLength(1);

    mocked.listTeamMatches.mockResolvedValue([
      match({ status: "CONFIRMED", viewerRoles: ["AWAY_MANAGER", "PLAYER"], rosterLockedAt: "2026-12-05T17:00:00Z", roster: lockedRoster }),
    ]);
    await press(renderer, copy.teamMatchAccept);

    expect(mocked.respondToTeamMatch).toHaveBeenCalledWith("match-1", "accept");
    const shown = texts(renderer);
    expect(shown).toEqual(
      expect.arrayContaining([copy.teamMatchStatusConfirmed, copy.teamMatchRosterTitle, "Besa", "Goran", copy.teamMatchCheckedInByQr]),
    );
    expect(shown).not.toContain(copy.teamMatchRosterPending);
    expect(buttons(renderer, copy.teamMatchAccept)).toHaveLength(0);
  });

  it("shows the translated reason when the other team already plays at that time", async () => {
    mocked.listTeamMatches.mockResolvedValue([match({ viewerRoles: ["AWAY_MANAGER"] })]);
    mocked.respondToTeamMatch.mockRejectedValue(new ApiError("conflict", 409, "TEAM_MATCH_TIME_CONFLICT"));
    const renderer = await render();
    await press(renderer, copy.teamMatchAccept);
    expect(texts(renderer)).toContain(copy.errorTeamMatchTimeConflict);
  });

  it("lets the home team assign a referee found by name, never by raw ID", async () => {
    mocked.listTeamMatches.mockResolvedValue([match({ status: "CONFIRMED", roster: lockedRoster })]);
    mocked.assignTeamMatchReferee.mockRejectedValueOnce(new ApiError("conflict", 422, "REFEREE_CONFLICT"));
    mocked.searchPlayers.mockResolvedValue([
      { id: "ref-1", username: "referee", displayName: "Rexhep Referee", city: "Skopje", bio: null, locale: "en", activitySlugs: [] },
    ]);
    const renderer = await render();
    expect(texts(renderer)).toContain(copy.teamMatchNoReferee);
    expect(renderer.root.findAllByProps({ accessibilityLabel: copy.teamMatchRefereeUserId })).toHaveLength(0);

    await act(async () => {
      renderer.root.findAllByProps({ accessibilityLabel: copy.teamMatchUi.refereeLabel })[0].props.onChangeText("rexh");
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 400));
    });
    expect(mocked.searchPlayers).toHaveBeenCalledWith("rexh", undefined);
    await press(renderer, copy.teamMatchUi.assign);
    expect(mocked.assignTeamMatchReferee).toHaveBeenCalledWith("match-1", "ref-1");
    expect(texts(renderer)).toContain(copy.errorRefereeConflict);

    mocked.assignTeamMatchReferee.mockResolvedValue(match({}));
    mocked.listTeamMatches.mockResolvedValue([
      match({ status: "CONFIRMED", roster: lockedRoster, refereeUserId: "ref-1", refereeUsername: "referee" }),
    ]);
    await press(renderer, copy.teamMatchUi.assign);
    expect(texts(renderer)).toContain(copy.teamMatchReferee.replace("{name}", "referee"));
  });

  it("lets the assigned referee check players in by hand during the check-in window", async () => {
    const live = match({
      status: "CONFIRMED",
      viewerRoles: ["REFEREE"],
      refereeUserId: "ref-1",
      refereeUsername: "referee",
      startAt: "2026-12-05T17:30:00Z",
      endAt: "2026-12-05T19:00:00Z",
      checkInOpensAt: "2026-12-05T16:30:00Z",
      roster: lockedRoster,
    });
    mocked.listTeamMatches.mockResolvedValue([live]);
    mocked.refereeCheckIn.mockResolvedValue(player({ userId: "user-3", checkedInAt: "2026-12-05T17:00:00Z", checkInMethod: "REFEREE" }));
    const renderer = await render();

    // Two players have not checked in yet; the referee can check each of them in, and scan QR codes.
    expect(buttons(renderer, copy.teamMatchRefereeCheckIn)).toHaveLength(2);
    expect(buttons(renderer, copy.teamMatchScanQr)).toHaveLength(1);
    expect(buttons(renderer, copy.teamMatchShowQr)).toHaveLength(0);

    mocked.listTeamMatches.mockResolvedValue([
      { ...live, roster: lockedRoster.map((entry) => entry.userId === "user-3" ? { ...entry, checkedInAt: "2026-12-05T17:00:00Z", checkInMethod: "REFEREE" as const } : entry) },
    ]);
    await act(async () => {
      buttons(renderer, copy.teamMatchRefereeCheckIn)[1].props.onPress();
    });
    expect(mocked.refereeCheckIn).toHaveBeenCalledWith("match-1", "user-3");
    expect(texts(renderer)).toContain(copy.teamMatchCheckedInByReferee);
    expect(buttons(renderer, copy.teamMatchRefereeCheckIn)).toHaveLength(1);

    mocked.refereeCheckIn.mockRejectedValue(new ApiError("closed", 409, "CHECK_IN_WINDOW_CLOSED"));
    await press(renderer, copy.teamMatchRefereeCheckIn);
    expect(texts(renderer)).toContain(copy.errorCheckInWindowClosed);
  });

  it("lets a rostered player report an absent player once the match has started", async () => {
    const started = match({
      status: "CONFIRMED",
      viewerRoles: ["PLAYER"],
      startAt: "2026-12-05T16:30:00Z",
      endAt: "2026-12-05T18:00:00Z",
      checkInOpensAt: "2026-12-05T15:30:00Z",
      roster: lockedRoster,
    });
    mocked.listTeamMatches.mockResolvedValue([started]);
    mocked.reportNoShow.mockResolvedValue({
      id: "report-1",
      matchId: "match-1",
      reporterUserId: "me",
      reportedUserId: "user-3",
      reporterRole: "PARTICIPANT",
      note: null,
      status: "PENDING_REVIEW",
      createdAt: "2026-12-05T17:00:00Z",
    });
    const renderer = await render();

    // Not for yourself and not for players who checked in: only Goran can be reported.
    expect(buttons(renderer, copy.teamMatchReportNoShow)).toHaveLength(1);
    expect(buttons(renderer, copy.teamMatchShowQr)).toHaveLength(1);

    mocked.listTeamMatches.mockResolvedValue([
      { ...started, roster: lockedRoster.map((entry) => entry.userId === "user-3" ? { ...entry, reportedByViewer: true } : entry) },
    ]);
    await press(renderer, copy.teamMatchReportNoShow);
    expect(mocked.reportNoShow).toHaveBeenCalledWith("match-1", "user-3");
    expect(texts(renderer)).toEqual(expect.arrayContaining([copy.teamMatchReportSent, copy.teamMatchReported]));
    expect(buttons(renderer, copy.teamMatchReportNoShow)).toHaveLength(0);
  });

  it("shows the translated rejection when someone outside the match reports a no-show (AC-18)", async () => {
    mocked.listTeamMatches.mockResolvedValue([
      match({ status: "CONFIRMED", viewerRoles: ["PLAYER"], startAt: "2026-12-05T16:30:00Z", endAt: "2026-12-05T18:00:00Z", roster: lockedRoster }),
    ]);
    mocked.reportNoShow.mockRejectedValue(new ApiError("forbidden", 403, "NOT_MATCH_PARTICIPANT"));
    const renderer = await render();
    await press(renderer, copy.teamMatchReportNoShow);
    expect(texts(renderer)).toContain(copy.errorNotMatchParticipant);
    expect(texts(renderer)).not.toContain(copy.teamMatchReportSent);
  });

  it("does not offer no-show reports before the start or for unconfirmed matches", async () => {
    mocked.listTeamMatches.mockResolvedValue([match({ status: "CONFIRMED", viewerRoles: ["PLAYER"], roster: lockedRoster })]);
    const renderer = await render();
    expect(buttons(renderer, copy.teamMatchReportNoShow)).toHaveLength(0);
    // Check-in opens an hour before the start, so the QR code is not offered a day ahead either.
    expect(buttons(renderer, copy.teamMatchShowQr)).toHaveLength(0);
  });

  it("opens the player's QR check-in code", async () => {
    mocked.listTeamMatches.mockResolvedValue([
      match({ status: "CONFIRMED", viewerRoles: ["PLAYER"], startAt: "2026-12-05T17:30:00Z", endAt: "2026-12-05T19:00:00Z", checkInOpensAt: "2026-12-05T16:30:00Z", roster: lockedRoster }),
    ]);
    mocked.issueCheckInToken.mockResolvedValue({ matchId: "match-1", userId: "me", token: "ekc1.payload.signature", expiresAt: new Date(Date.now() + 120_000).toISOString() });
    const renderer = await render();
    await press(renderer, copy.teamMatchShowQr);
    expect(mocked.issueCheckInToken).toHaveBeenCalledWith("match-1");
    expect(texts(renderer)).toEqual(expect.arrayContaining([copy.qrCheckInTitle, copy.qrCheckInShowHint]));
    expect(renderer.root.findAllByProps({ testID: "check-in-qr" }).length).toBeGreaterThan(0);
    await act(async () => {
      renderer.unmount();
    });
  });

  it("shows an error when team matches cannot be loaded", async () => {
    mocked.listTeamMatches.mockRejectedValue(new Error("network"));
    const renderer = await render();
    expect(texts(renderer)).toContain(copy.teamMatchError);
  });
});
