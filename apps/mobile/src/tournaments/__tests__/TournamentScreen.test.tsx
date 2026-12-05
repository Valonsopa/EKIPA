import { act, create, type ReactTestInstance, type ReactTestRenderer } from "react-test-renderer";
import { Text, TextInput } from "react-native";
import { getCopy } from "@ekipa/i18n";
import * as api from "../../api";
import { ApiError } from "../../api";
import { parseScore, TournamentScreen } from "../TournamentScreen";
import { fixture, tournament } from "../__fixtures__/tournamentData";

jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));

jest.mock("../../api", () => ({
  ...jest.requireActual("../../api"),
  listTournaments: jest.fn(),
  listOfficialTeams: jest.fn(),
  getTournament: jest.fn(),
  submitFixtureResult: jest.fn(),
  confirmFixtureResult: jest.fn(),
  disputeFixtureResult: jest.fn(),
  registerTournamentTeam: jest.fn(),
  createTournament: jest.fn(),
}));

const listTournaments = api.listTournaments as jest.MockedFunction<typeof api.listTournaments>;
const listOfficialTeams = api.listOfficialTeams as jest.MockedFunction<typeof api.listOfficialTeams>;
const getTournament = api.getTournament as jest.MockedFunction<typeof api.getTournament>;
const submitFixtureResult = api.submitFixtureResult as jest.MockedFunction<typeof api.submitFixtureResult>;
const confirmFixtureResult = api.confirmFixtureResult as jest.MockedFunction<typeof api.confirmFixtureResult>;
const disputeFixtureResult = api.disputeFixtureResult as jest.MockedFunction<typeof api.disputeFixtureResult>;
const registerTournamentTeam = api.registerTournamentTeam as jest.MockedFunction<typeof api.registerTournamentTeam>;
const createTournament = api.createTournament as jest.MockedFunction<typeof api.createTournament>;
const copy = getCopy("en");

function flatten(node: ReactTestInstance): string {
  return node.children.map((child) => (typeof child === "string" ? child : flatten(child))).join("");
}

function texts(renderer: ReactTestRenderer): string[] {
  return renderer.root.findAllByType(Text).map(flatten);
}

function button(renderer: ReactTestRenderer, label: string): ReactTestInstance {
  const found = renderer.root.findAll(
    (node) =>
      node.props.accessibilityRole === "button" &&
      typeof node.props.onPress === "function" &&
      node.findAllByType(Text).some((text) => flatten(text) === label),
  );
  if (found.length === 0) throw new Error(`No button labelled ${label}`);
  return found[0];
}

function input(renderer: ReactTestRenderer, label: string): ReactTestInstance {
  return renderer.root.findAll((node) => node.type === TextInput && node.props.accessibilityLabel === label)[0];
}

/** The pressable inside the element with this test id (rows put the id on their wrapper). */
function tappable(renderer: ReactTestRenderer, testID: string): ReactTestInstance {
  const holder = renderer.root.findAll((node) => node.props.testID === testID)[0];
  if (typeof holder.props.onPress === "function") return holder;
  return holder.findAll((node) => typeof node.props.onPress === "function")[0];
}

async function press(node: ReactTestInstance) {
  await act(async () => {
    node.props.onPress();
  });
}

async function type(node: ReactTestInstance, value: string) {
  await act(async () => {
    node.props.onChangeText(value);
  });
}

const mounted: ReactTestRenderer[] = [];

async function openCup(): Promise<ReactTestRenderer> {
  let renderer: ReactTestRenderer | undefined;
  await act(async () => {
    renderer = create(
      <TournamentScreen locale="en" activities={[]} selectedActivitySlugs={[]} onClose={jest.fn()} onSessionExpired={jest.fn()} />,
    );
  });
  if (!renderer) throw new Error("Screen did not render");
  mounted.push(renderer);
  await press(tappable(renderer, "tournament-cup-1"));
  return renderer;
}

afterEach(async () => {
  // Unmount so the screen's timers stop; otherwise Jest never exits on a single-process runner (CI).
  await act(async () => {
    mounted.splice(0).forEach((renderer) => renderer.unmount());
  });
});

beforeEach(() => {
  jest.clearAllMocks();
  listTournaments.mockResolvedValue([
    {
      id: "cup-1",
      activitySlug: "football",
      name: "Skopje Cup",
      format: "GROUPS_KNOCKOUT",
      status: "KNOCKOUT",
      teamCount: 5,
      organiserUserId: "org",
      organiserUsername: "organiser",
      championTeamName: null,
      createdAt: "2026-11-30T10:00:00Z",
    },
  ]);
  listOfficialTeams.mockResolvedValue([]);
});

describe("TournamentScreen", () => {
  it("lists tournaments and opens one with its standings, bracket and team ratings", async () => {
    getTournament.mockResolvedValue(tournament());
    const renderer = await openCup();
    expect(getTournament).toHaveBeenCalledWith("cup-1");
    const shown = texts(renderer);
    expect(shown).toContain("Skopje Cup");
    expect(shown).toContain(copy.tournamentStatusKnockout);
    expect(shown).toContain(copy.tournamentStandingsTitle);
    expect(shown).toContain(copy.bracketTitle);
    expect(shown).toContain(
      [copy.tournamentSeed.replace("{seed}", "1"), copy.tournamentRating.replace("{rating}", "1032")].join(" · "),
    );
    expect(renderer.root.findAllByProps({ testID: "bracket-fixture-1-1" }).length).toBeGreaterThan(0);
  });

  it("lets a team captain enter a group score, then reloads the tournament", async () => {
    getTournament.mockResolvedValue(tournament());
    submitFixtureResult.mockResolvedValue(fixture({ id: "gB1" }));
    const renderer = await openCup();
    await press(tappable(renderer, "group-fixture-gB1"));

    // Submitting without scores says what is missing instead of a dead button.
    await press(button(renderer, copy.fixtureSubmitScore));
    expect(submitFixtureResult).not.toHaveBeenCalled();
    expect(texts(renderer)).toContain(copy.tournamentUi.scoreInvalid);
    await type(input(renderer, copy.fixtureHomeScore), "2");
    await type(input(renderer, copy.fixtureAwayScore), "1");
    await press(button(renderer, copy.fixtureSubmitScore));

    expect(submitFixtureResult).toHaveBeenCalledWith("cup-1", "gB1", 2, 1);
    expect(getTournament).toHaveBeenCalledTimes(2);
    // Only the referee or the organiser confirms; a captain gets no confirm button.
    expect(() => button(renderer, copy.fixtureConfirm)).toThrow();
  });

  it("lets a captain dispute a submitted score and shows the translated server error", async () => {
    const submitted = tournament({
      fixtures: [
        fixture({
          id: "gB1",
          stage: "GROUP",
          groupLabel: "B",
          status: "READY",
          homeTeamId: "bravo",
          homeTeamName: "Bravo",
          awayTeamId: "echo",
          awayTeamName: "Echo",
          viewerRoles: ["AWAY_MANAGER"],
          result: {
            id: "res",
            status: "SUBMITTED",
            homeScore: 3,
            awayScore: 1,
            submittedByUserId: "bravo-owner",
            verifiedByUserId: null,
            verifiedAt: null,
            dispute: null,
          },
        }),
      ],
    });
    getTournament.mockResolvedValue(submitted);
    disputeFixtureResult.mockRejectedValue(new ApiError("ignored", 409, "RESULT_ALREADY_VERIFIED"));
    const renderer = await openCup();
    await press(tappable(renderer, "group-fixture-gB1"));
    expect(texts(renderer)).toContain(copy.fixtureResultSubmitted.replace("{home}", "3").replace("{away}", "1"));

    await type(input(renderer, copy.fixtureDisputeReason), "It was 1-3");
    await press(button(renderer, copy.fixtureDispute));
    expect(disputeFixtureResult).toHaveBeenCalledWith("cup-1", "gB1", "It was 1-3");
    expect(texts(renderer)).toContain(copy.errorResultAlreadyVerified);
  });

  it("shows the disputed score and the reason to whoever has to decide it", async () => {
    getTournament.mockResolvedValue(tournament({
      fixtures: [
        fixture({
          id: "gB1",
          stage: "GROUP",
          groupLabel: "B",
          status: "READY",
          homeTeamId: "bravo",
          homeTeamName: "Bravo",
          awayTeamId: "echo",
          awayTeamName: "Echo",
          viewerRoles: ["HOME_MANAGER"],
          result: {
            id: "res",
            status: "DISPUTED",
            homeScore: 2,
            awayScore: 0,
            submittedByUserId: "bravo-owner",
            verifiedByUserId: null,
            verifiedAt: null,
            dispute: {
              id: "d1",
              status: "OPEN",
              reason: "The second goal was offside",
              openedByUserId: "echo-owner",
              reviewerUserId: null,
              resolutionNote: null,
              openedAt: "2026-12-05T15:00:00Z",
              closedAt: null,
            },
          },
        }),
      ],
    }));
    const renderer = await openCup();
    await press(tappable(renderer, "group-fixture-gB1"));
    expect(texts(renderer)).toContain(copy.tournamentUi.submittedScore.replace("{home}", "2").replace("{away}", "0"));
    expect(texts(renderer)).toContain(copy.tournamentUi.disputeReasonLine.replace("{reason}", "The second goal was offside"));
  });

  it("gives the referee the confirm button for a submitted knockout score", async () => {
    const withReferee = tournament({
      fixtures: [
        fixture({
          id: "final",
          round: 1,
          slot: 1,
          status: "READY",
          homeTeamId: "alpha",
          homeTeamName: "Alpha",
          awayTeamId: "bravo",
          awayTeamName: "Bravo",
          refereeUserId: "me",
          refereeUsername: "ref",
          viewerRoles: ["REFEREE"],
          result: {
            id: "res",
            status: "SUBMITTED",
            homeScore: 1,
            awayScore: 0,
            submittedByUserId: "me",
            verifiedByUserId: null,
            verifiedAt: null,
            dispute: null,
          },
        }),
      ],
      groups: [],
    });
    getTournament.mockResolvedValue(withReferee);
    confirmFixtureResult.mockResolvedValue(withReferee.fixtures[0]);
    const renderer = await openCup();
    await press(tappable(renderer, "bracket-fixture-1-1"));
    expect(texts(renderer)).toContain(copy.teamMatchReferee.replace("{name}", "ref"));
    await press(button(renderer, copy.fixtureConfirm));
    expect(confirmFixtureResult).toHaveBeenCalledWith("cup-1", "final");
    expect(() => button(renderer, copy.fixtureDispute)).toThrow();
  });

  it("offers registration for the captain's own teams of the same activity while registration is open", async () => {
    getTournament.mockResolvedValue(tournament({ status: "REGISTRATION", fixtures: [], groups: [], teams: [] }));
    registerTournamentTeam.mockResolvedValue(tournament());
    listOfficialTeams.mockResolvedValue([
      { id: "mine", ownerId: "me", ownerUsername: "me", activitySlug: "football", activityName: "Football", name: "Vardar Five", description: null, status: "ACTIVE", memberCount: 5, viewerStatus: "OWNER", createdAt: "2026-11-01T10:00:00Z" },
      { id: "other-sport", ownerId: "me", ownerUsername: "me", activitySlug: "basketball", activityName: "Basketball", name: "Hoops", description: null, status: "ACTIVE", memberCount: 5, viewerStatus: "OWNER", createdAt: "2026-11-01T10:00:00Z" },
      { id: "not-mine", ownerId: "x", ownerUsername: "x", activitySlug: "football", activityName: "Football", name: "Others", description: null, status: "ACTIVE", memberCount: 5, viewerStatus: "MEMBER", createdAt: "2026-11-01T10:00:00Z" },
    ]);
    const renderer = await openCup();
    await press(button(renderer, copy.tournamentRegisterTeam.replace("{name}", "Vardar Five")));
    expect(registerTournamentTeam).toHaveBeenCalledWith("cup-1", "mine");
    expect(() => button(renderer, copy.tournamentRegisterTeam.replace("{name}", "Hoops"))).toThrow();
    expect(() => button(renderer, copy.tournamentRegisterTeam.replace("{name}", "Others"))).toThrow();
  });

  it("accepts only whole scores from 0 to 999", () => {
    expect(parseScore("3")).toBe(3);
    expect(parseScore(" 12 ")).toBe(12);
    expect(parseScore("")).toBeNull();
    expect(parseScore("-1")).toBeNull();
    expect(parseScore("1.5")).toBeNull();
    expect(parseScore("1000")).toBeNull();
  });
});

describe("TournamentScreen organiser form", () => {
  async function openList(): Promise<ReactTestRenderer> {
    let renderer: ReactTestRenderer | undefined;
    await act(async () => {
      renderer = create(
        <TournamentScreen locale="en" activities={[{ slug: "football", name: "Football", description: "", iconKey: "football", pilot: true, formats: [] }]} selectedActivitySlugs={["football"]} onClose={jest.fn()} onSessionExpired={jest.fn()} />,
      );
    });
    if (!renderer) throw new Error("Screen did not render");
    return renderer;
  }

  it("keeps the organiser form behind one quiet row, not an orange primary button on every account", async () => {
    const renderer = await openList();
    expect(texts(renderer)).toContain(copy.tournamentsDescription);
    expect(texts(renderer)).not.toContain(copy.tournamentCreate);
    expect(texts(renderer)).toContain(copy.tournamentUi.createRow);
    const row = button(renderer, copy.tournamentUi.createRow);
    await press(row);
    expect(texts(renderer)).toContain(copy.tournamentCreate);
    // The submit button is secondary, never the screen's single primary action.
    const primary = renderer.root.findAll((node) => node.props.testID === "tournament-create" && node.props.variant === "primary");
    expect(primary).toHaveLength(0);
  });

  it("explains a refusal in plain words next to the form", async () => {
    createTournament.mockRejectedValue(new ApiError("Forbidden", 403, "FORBIDDEN"));
    const renderer = await openList();
    await press(button(renderer, copy.tournamentUi.createRow));
    await type(input(renderer, copy.tournamentName), "Skopje Spring Cup");
    await press(button(renderer, copy.tournamentCreate));
    expect(createTournament).toHaveBeenCalled();
    expect(texts(renderer)).toContain(copy.tournamentUi.createRefused);
  });
});
