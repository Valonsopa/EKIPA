import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { getCopy } from "@ekipa/i18n";
import * as api from "../../api";
import type { Match } from "../../api";
import { fakeApp, withApp } from "../../app/testing/fakeApp";
import { pressable, texts } from "../../moderation/testing/renderHelpers";
import { activeFilters, EMPTY_FILTERS, SearchScreen, withoutFilter } from "../SearchScreen";

jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));

jest.mock("../../api", () => ({
  ...jest.requireActual("../../api"),
  listMatches: jest.fn(),
  listAvailability: jest.fn(),
  listOfficialTeams: jest.fn(),
  searchVenues: jest.fn(),
  searchDiscoveries: jest.fn(),
}));

const mocked = {
  listMatches: api.listMatches as jest.MockedFunction<typeof api.listMatches>,
  listAvailability: api.listAvailability as jest.MockedFunction<typeof api.listAvailability>,
  listOfficialTeams: api.listOfficialTeams as jest.MockedFunction<typeof api.listOfficialTeams>,
  searchVenues: api.searchVenues as jest.MockedFunction<typeof api.searchVenues>,
  searchDiscoveries: api.searchDiscoveries as jest.MockedFunction<typeof api.searchDiscoveries>,
};
const copy = getCopy("en");
const t = copy.search;

function footballMatch(id: string): Match {
  return {
    id,
    ownerId: "o",
    ownerUsername: "o",
    ownerDisplayName: "O",
    activitySlug: "football",
    title: `Game ${id}`,
    description: null,
    startAt: new Date(Date.now() + 3_600_000).toISOString(),
    endAt: new Date(Date.now() + 7_200_000).toISOString(),
    maxPlayers: 10,
    participantCount: 4,
    availableSpots: 6,
    status: "OPEN",
    viewerStatus: "NONE",
    offerExpiresAt: null,
    resultText: null,
    resultSubmittedAt: null,
    createdAt: new Date().toISOString(),
    city: "Skopje",
  };
}

async function settle() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 400));
  });
}

async function tapChip(renderer: ReactTestRenderer, label: string) {
  await act(async () => {
    pressable(renderer, label, "radio").props.onPress();
  });
  await settle();
}

describe("search filters", () => {
  it("start at All with nothing active, and keep the play mode only for Looking to play", () => {
    expect(activeFilters(EMPTY_FILTERS)).toEqual([]);
    const availability = { ...EMPTY_FILTERS, type: "AVAILABILITY" as const, mode: "PLAYER_LFG" as const };
    expect(activeFilters(availability)).toEqual(["type", "mode"]);
    expect(activeFilters({ ...availability, type: "MATCH" })).toEqual(["type"]);
    expect(withoutFilter(availability, "type")).toEqual(EMPTY_FILTERS);
  });
});

describe("SearchScreen empty state", () => {
  beforeEach(() => {
    Object.values(mocked).forEach((mock) => mock.mockReset());
    // Two football matches this week; nothing for basketball.
    mocked.listMatches.mockImplementation(async (filters = {}) => (filters.activitySlug === "basketball" ? [] : [footballMatch("a"), footballMatch("b")]));
    mocked.listAvailability.mockResolvedValue([]);
    mocked.listOfficialTeams.mockResolvedValue([]);
    mocked.searchVenues.mockResolvedValue({ items: [], page: 0, size: 20, totalItems: 0, hasNext: false });
    mocked.searchDiscoveries.mockResolvedValue([]);
  });

  it("names the filter that hides the most results and removes it in one tap", async () => {
    let renderer: ReactTestRenderer | undefined;
    await act(async () => {
      renderer = create(withApp(<SearchScreen />, fakeApp({ stack: [{ name: "search" }] })));
    });
    if (!renderer) throw new Error("Search did not render");
    const screen = renderer;
    await settle();
    // Filters alone search: with no text the browse endpoints answer.
    expect(texts(screen)).toEqual(expect.arrayContaining(["Game a", "Game b"]));

    await tapChip(screen, t.typeMatches);
    await tapChip(screen, "Basketball");
    expect(mocked.searchDiscoveries).not.toHaveBeenCalled();
    const shown = texts(screen);
    expect(shown).toContain(t.emptyTitle);
    expect(shown).toContain(t.emptyNarrowestOther.replace("{filter}", "Basketball").replace("{n}", "2"));

    await act(async () => {
      pressable(screen, t.removeFilter.replace("{filter}", "Basketball")).props.onPress();
    });
    await settle();
    expect(texts(screen)).toEqual(expect.arrayContaining(["Game a", "Game b"]));
    expect(texts(screen)).not.toContain(t.emptyTitle);
  });

  it("falls back to general advice when no single filter explains the empty result", async () => {
    mocked.listMatches.mockResolvedValue([]);
    let renderer: ReactTestRenderer | undefined;
    await act(async () => {
      renderer = create(withApp(<SearchScreen />, fakeApp({ stack: [{ name: "search" }] })));
    });
    if (!renderer) throw new Error("Search did not render");
    await settle();
    await tapChip(renderer, t.typeMatches);
    expect(texts(renderer)).toEqual(expect.arrayContaining([t.emptyTitle, t.emptyFallback]));
  });
});
