import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { getCopy } from "@ekipa/i18n";
import * as api from "../../api";
import type { Match } from "../../api";
import { fakeApp, withApp } from "../../app/testing/fakeApp";
import { pressable, texts } from "../../moderation/testing/renderHelpers";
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

  it("opens Search (matches, friends, places) from the search bar at the top", async () => {
    listMatches.mockResolvedValue([]);
    const push = jest.fn();
    const renderer = await render(push);
    const bar = renderer.root.findAll((node) => node.props.testID === "home-search" && node.props.onPress)[0];
    expect(bar.props.accessibilityLabel).toBe(copy.home.searchLabel);
    expect(texts(renderer)).toContain(copy.home.searchPlaceholder);
    await act(async () => {
      bar.props.onPress();
    });
    expect(push).toHaveBeenCalledWith({ name: "search", autoFocus: true });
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

  function tonightOnly(items: Match[]) {
    listMatches.mockImplementation(async (filters = {}) =>
      filters.city && filters.openOnly && filters.from && Date.parse(filters.from) <= NOW.getTime() + 60_000 ? items : [],
    );
  }

  it("shows the empty message with a clear-filter action when the chosen filter has no game tonight", async () => {
    tonightOnly([match({ id: "one", title: "Only five-a-side", activitySlug: "basketball", format: "3v3" })]);
    const renderer = await render();
    expect(texts(renderer)).toContain(copy.home.allCount.replace("{n}", "1"));

    await act(async () => {
      pressable(renderer, "Football", "radio").props.onPress();
    });
    expect(renderer.root.findAll((node) => node.props.testID === "home-filter-empty").length).toBeGreaterThan(0);
    expect(texts(renderer)).toContain(copy.home.filterEmptyTitle);
    expect(texts(renderer)).not.toContain(copy.home.allCount.replace("{n}", "1"));

    await act(async () => {
      pressable(renderer, copy.home.clearFilter).props.onPress();
    });
    expect(renderer.root.findAll((node) => node.props.testID === "home-filter-empty")).toHaveLength(0);
    expect(texts(renderer)).toContain("Only five-a-side");
    expect(texts(renderer)).toContain(copy.home.allCount.replace("{n}", "1"));
  });

  it("uses a neutral heading, not a city name, when no city is chosen", async () => {
    listMatches.mockResolvedValue([]);
    let renderer: ReactTestRenderer | undefined;
    await act(async () => {
      renderer = create(withApp(<HomeScreen onChooseCity={jest.fn()} now={NOW} />, fakeApp({ city: null })));
    });
    const shown = texts(renderer as ReactTestRenderer);
    expect(shown).toContain(copy.ui.tabHome);
    expect(shown.some((line) => line.includes(copy.cities.chooseTitle) && line.includes(copy.home.tonightIn.replace(" {city}", "")))).toBe(false);
    expect(shown).toContain(copy.home.tonight);
  });

  it("shows one error with one retry when nothing loads, not one block per section", async () => {
    listMatches.mockRejectedValue(new api.NetworkError());
    const renderer = await render();
    expect(texts(renderer).filter((line) => line === copy.errors.offline)).toHaveLength(1);
    expect(texts(renderer).filter((line) => line === copy.ui.tryAgain)).toHaveLength(1);
  });

  it("puts the next match and three games tonight in the first screen: compact headers and a two-line ticket", async () => {
    const games = ["a", "b", "c", "d"].map((id, index) =>
      match({ id, title: `Game ${id}`, startAt: `2026-12-05T${18 + index}:00:00Z`, endAt: `2026-12-05T${19 + index}:30:00Z` }),
    );
    listMatches.mockImplementation(async (filters = {}) => {
      if (filters.openOnly) return filters.from && Date.parse(filters.from) <= NOW.getTime() + 60_000 ? games : [];
      return [match({ id: "mine", title: "My game", viewerStatus: "PARTICIPANT", startAt: "2026-12-05T17:00:00Z", endAt: "2026-12-05T18:00:00Z" })];
    });
    const renderer = await render();
    const ticket = renderer.root.findAll((node) => node.props.testID === "home-next-match")[0];
    expect(ticket).toBeDefined();
    // Place and detail share one line, so the ticket has no separate place row.
    expect(texts(renderer).filter((line) => line.includes("Football 5v5 · 7/10") && line.includes("City park"))).toHaveLength(1);
    const headers = renderer.root.findAll((node) => node.props.compact === true && typeof node.props.title === "string");
    expect(headers.length).toBeGreaterThanOrEqual(3);
    const rows = renderer.root.findAll((node) => typeof node.props.testID === "string" && node.props.testID.startsWith("home-match-") && node.props.title);
    expect(rows.length).toBeGreaterThanOrEqual(3);
  });
});
