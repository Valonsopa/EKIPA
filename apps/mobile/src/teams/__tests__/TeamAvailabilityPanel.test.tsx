import { act, create, type ReactTestInstance, type ReactTestRenderer } from "react-test-renderer";
import { Text } from "react-native";
import { getCopy } from "@ekipa/i18n";
import * as api from "../../api";
import type { OfficialTeam, TeamAvailability } from "../../api";
import { SportThemeProvider } from "../../theme/sportTheme";
import { TEAM_AVAILABILITY_HOURS, TeamAvailabilityPanel } from "../TeamAvailabilityPanel";

jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));

jest.mock("../../api", () => ({
  ...jest.requireActual("../../api"),
  listTeamAvailability: jest.fn(),
  createTeamAvailability: jest.fn(),
  updateTeamAvailability: jest.fn(),
}));

const listTeamAvailability = api.listTeamAvailability as jest.MockedFunction<typeof api.listTeamAvailability>;
const createTeamAvailability = api.createTeamAvailability as jest.MockedFunction<typeof api.createTeamAvailability>;
const updateTeamAvailability = api.updateTeamAvailability as jest.MockedFunction<typeof api.updateTeamAvailability>;
const copy = getCopy("en");

const ownTeam: OfficialTeam = {
  id: "team-own",
  ownerId: "me",
  ownerUsername: "me",
  activitySlug: "football",
  activityName: "Football",
  name: "My Eleven",
  description: null,
  status: "PENDING",
  memberCount: 5,
  viewerStatus: "OWNER",
  createdAt: "2026-12-01T10:00:00Z",
};

function availability(overrides: Partial<TeamAvailability>): TeamAvailability {
  return {
    id: "availability-1",
    teamId: "team-other",
    teamName: "Vardar Friends",
    ownerUsername: "vardar",
    activitySlug: "football",
    activityName: "Football",
    memberCount: 7,
    mode: "TEAM_LFO",
    formatCode: null,
    city: "Skopje",
    platform: null,
    message: "Friendly on Saturday",
    status: "OPEN",
    availableFrom: null,
    availableUntil: null,
    expiresAt: "2026-12-03T18:00:00Z",
    createdAt: "2026-12-02T18:00:00Z",
    updatedAt: "2026-12-02T18:00:00Z",
    viewerStatus: "NONE",
    ...overrides,
  };
}

function flatten(node: ReactTestInstance): string {
  return node.children.map((child) => (typeof child === "string" ? child : flatten(child))).join("");
}

function texts(renderer: ReactTestRenderer): string[] {
  return renderer.root.findAllByType(Text).map(flatten);
}

function button(renderer: ReactTestRenderer, label: string, role = "button"): ReactTestInstance {
  const found = renderer.root.findAll(
    (node) =>
      node.props.accessibilityRole === role &&
      typeof node.props.onPress === "function" &&
      node.findAllByType(Text).some((text) => flatten(text) === label),
  );
  if (found.length === 0) throw new Error(`No button labelled ${label}`);
  return found[0];
}

async function render(managedTeams: OfficialTeam[] = [], activitySlug?: string): Promise<ReactTestRenderer> {
  let renderer: ReactTestRenderer | undefined;
  await act(async () => {
    renderer = create(
      <SportThemeProvider>
        <TeamAvailabilityPanel
          locale="en"
          activitySlug={activitySlug}
          managedTeams={managedTeams}
          onSessionExpired={jest.fn()}
        />
      </SportThemeProvider>,
    );
  });
  if (!renderer) throw new Error("Panel did not render");
  return renderer;
}

describe("TeamAvailabilityPanel", () => {
  beforeEach(() => {
    listTeamAvailability.mockReset();
    createTeamAvailability.mockReset();
    updateTeamAvailability.mockReset();
  });

  it("lists available teams with their mode, members, city and message", async () => {
    listTeamAvailability.mockResolvedValue([
      availability({}),
      availability({ id: "availability-2", teamId: "team-3", teamName: "Tetovo United", mode: "TEAM_LTP", city: null, message: null }),
    ]);
    const renderer = await render([], "football");

    expect(listTeamAvailability).toHaveBeenCalledWith({ locale: "en", activitySlug: "football" });
    const shown = texts(renderer);
    expect(shown).toEqual(
      expect.arrayContaining([
        copy.teamAvailabilityTitle,
        "Vardar Friends",
        `Football · ${copy.teamAvailabilityLfo}`,
        `@vardar · ${copy.teamAvailabilityMembers.replace("{count}", "7")}`,
        "Skopje",
        "Friendly on Saturday",
        "Tetovo United",
        `Football · ${copy.teamAvailabilityLtp}`,
      ]),
    );
    expect(shown).not.toContain(copy.teamAvailabilityEmpty);
    expect(shown).not.toContain(copy.teamAvailabilityManage);
  });

  it("shows the empty state when no team is available", async () => {
    listTeamAvailability.mockResolvedValue([]);
    const renderer = await render();
    expect(texts(renderer)).toContain(copy.teamAvailabilityEmpty);
  });

  it("lets a team owner mark the team available for 24 hours", async () => {
    listTeamAvailability.mockResolvedValue([]);
    createTeamAvailability.mockResolvedValue(availability({ teamId: ownTeam.id, teamName: ownTeam.name }));
    const renderer = await render([ownTeam]);
    expect(texts(renderer)).toEqual(expect.arrayContaining([copy.teamAvailabilityManage, "My Eleven"]));

    await act(async () => {
      button(renderer, copy.teamAvailabilityLtp, "radio").props.onPress();
    });
    listTeamAvailability.mockResolvedValue([availability({ teamId: ownTeam.id, teamName: ownTeam.name, mode: "TEAM_LTP" })]);
    const before = Date.now();
    await act(async () => {
      button(renderer, copy.teamAvailabilityMark).props.onPress();
    });

    expect(createTeamAvailability).toHaveBeenCalledWith(
      ownTeam.id,
      expect.objectContaining({ mode: "TEAM_LTP", city: undefined, message: undefined }),
    );
    const expiresAt = Date.parse(createTeamAvailability.mock.calls[0][1].expiresAt);
    expect(expiresAt - before).toBeGreaterThanOrEqual(TEAM_AVAILABILITY_HOURS * 3_600_000 - 1000);
    expect(expiresAt - before).toBeLessThanOrEqual(TEAM_AVAILABILITY_HOURS * 3_600_000 + 5000);
    expect(texts(renderer)).toContain(copy.teamAvailabilityClose);
  });

  it("lets a team owner close the team's open availability", async () => {
    listTeamAvailability.mockResolvedValue([availability({ id: "mine", teamId: ownTeam.id, teamName: ownTeam.name })]);
    updateTeamAvailability.mockResolvedValue(availability({ id: "mine", status: "CLOSED" }));
    const renderer = await render([ownTeam]);

    listTeamAvailability.mockResolvedValue([]);
    await act(async () => {
      button(renderer, copy.teamAvailabilityClose).props.onPress();
    });
    expect(updateTeamAvailability).toHaveBeenCalledWith("mine", { status: "CLOSED" });
    expect(texts(renderer)).toEqual(expect.arrayContaining([copy.teamAvailabilityMark, copy.teamAvailabilityEmpty]));
  });

  it("shows an error when availability cannot be loaded", async () => {
    listTeamAvailability.mockRejectedValue(new Error("network"));
    const renderer = await render();
    expect(texts(renderer)).toContain(copy.teamAvailabilityError);
  });
});
