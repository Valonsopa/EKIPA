import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { getCopy } from "@ekipa/i18n";
import * as api from "../../api";
import type { Match } from "../../api";
import { fakeApp, withApp } from "../../app/testing/fakeApp";
import { texts } from "../../moderation/testing/renderHelpers";
import { HomeScreen } from "../HomeScreen";

jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));

jest.mock("../../api", () => ({ ...jest.requireActual("../../api"), listMatches: jest.fn() }));

const listMatches = api.listMatches as jest.MockedFunction<typeof api.listMatches>;
const copy = getCopy("en");
// 17:00 in Skopje on Saturday 5 December 2026.
const NOW = new Date("2026-12-05T16:00:00Z");

function match(overrides: Partial<Match>): Match {
  return {
    id: "m1",
    ownerId: "other",
    ownerUsername: "besa",
    ownerDisplayName: "Besa",
    activitySlug: "football",
    title: "Five-a-side",
    description: null,
    startAt: "2026-12-05T19:00:00Z",
    endAt: "2026-12-05T20:30:00Z",
    maxPlayers: 10,
    participantCount: 7,
    availableSpots: 3,
    status: "OPEN",
    viewerStatus: "NONE",
    offerExpiresAt: null,
    resultText: null,
    resultSubmittedAt: null,
    createdAt: "2026-12-01T10:00:00Z",
    city: "Skopje",
    place: "City park",
    format: "5v5",
    ...overrides,
  };
}

async function render(push = jest.fn()): Promise<ReactTestRenderer> {
  let renderer: ReactTestRenderer | undefined;
  await act(async () => {
    renderer = create(withApp(<HomeScreen onChooseCity={jest.fn()} now={NOW} />, fakeApp({ push })));
  });
  if (!renderer) throw new Error("Home did not render");
  return renderer;
}

describe("HomeScreen", () => {
  beforeEach(() => listMatches.mockReset());

  it("asks for tonight's open matches in the Home city and lists them as MatchRows, earliest first", async () => {
    listMatches.mockImplementation(async (filters = {}) =>
      filters.city && filters.openOnly && filters.from && Date.parse(filters.from) <= NOW.getTime() + 60_000
        ? [
            match({ id: "late", title: "Late game", startAt: "2026-12-05T20:00:00Z", endAt: "2026-12-05T21:00:00Z" }),
            match({ id: "early", title: "Early game" }),
            match({ id: "full", title: "Full game", availableSpots: 0, status: "FULL" }),
          ]
        : [],
    );
    const push = jest.fn();
    const renderer = await render(push);

    const tonightCall = listMatches.mock.calls.find(([filters]) => filters?.city === "Skopje" && filters.openOnly);
    expect(tonightCall).toBeDefined();
    const rows = renderer.root.findAll((node) => typeof node.props.testID === "string" && node.props.testID.startsWith("home-match-") && node.props.title);
    expect(rows.map((row) => row.props.testID)).toEqual(["home-match-early", "home-match-late"]);
    const shown = texts(renderer);
    expect(shown).toContain(copy.home.tonightIn.replace("{city}", copy.cities.skopje));
    expect(shown).toEqual(expect.arrayContaining(["Early game", "Late game"]));
    expect(shown).not.toContain("Full game");

    await act(async () => {
      rows[0].props.onPress();
    });
    expect(push).toHaveBeenCalledWith({ name: "matchDetail", matchId: "early" });
  });

  it("shows the empty state with a create-match action when nothing is on tonight", async () => {
    listMatches.mockResolvedValue([]);
    const push = jest.fn();
    const renderer = await render(push);
    const empty = renderer.root.findAll((node) => node.props.testID === "home-empty")[0];
    expect(empty).toBeDefined();
    expect(texts(renderer)).toContain(copy.home.emptyTitle.replace("{city}", copy.cities.skopje));
    expect(texts(renderer)).not.toContain(copy.auth.welcomeBody);
  });
});
