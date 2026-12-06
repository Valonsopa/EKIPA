import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { copy as allCopy, getCopy, type Locale } from "@ekipa/i18n";
import * as api from "../../api";
import type { Match } from "../../api";
import { fakeApp, withApp } from "../../app/testing/fakeApp";
import { pressable, texts } from "../../moderation/testing/renderHelpers";
import { activeFilters, EMPTY_FILTERS, SearchScreen, withoutFilter } from "../SearchScreen";
import { fill } from "../../theme";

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

// Each test waits out several 350 ms search debounces; under the load of the full suite the default 5 s was too tight.
jest.setTimeout(20000);

async function settle() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 400));
  });
}

/** The filters live in a sheet behind the filter button at the end of the search bar. */
async function openFilters(renderer: ReactTestRenderer) {
  await act(async () => {
    renderer.root.findAll((node) => node.props.testID === "search-query-filter-button" && typeof node.props.onPress === "function")[0].props.onPress();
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

    await openFilters(screen);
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
    await openFilters(renderer);
    await tapChip(renderer, t.typeMatches);
    expect(texts(renderer)).toEqual(expect.arrayContaining([t.emptyTitle, t.emptyFallback]));
  });
});

describe("SearchScreen bar and filter sheet", () => {
  beforeEach(() => {
    Object.values(mocked).forEach((mock) => mock.mockReset());
    mocked.listMatches.mockResolvedValue([footballMatch("a")]);
    mocked.listAvailability.mockResolvedValue([]);
    mocked.listOfficialTeams.mockResolvedValue([]);
    mocked.searchVenues.mockResolvedValue({ items: [], page: 0, size: 20, totalItems: 0, hasNext: false });
    mocked.searchDiscoveries.mockResolvedValue([]);
  });

  it("shows no filter chips on the screen, counts active filters on the filter button and resets them", async () => {
    let renderer: ReactTestRenderer | undefined;
    await act(async () => {
      renderer = create(withApp(<SearchScreen />, fakeApp({ stack: [{ name: "search" }] })));
    });
    if (!renderer) throw new Error("Search did not render");
    const screen = renderer;
    await settle();
    // Nothing but the bar: the sport and city choices are not on the page until the sheet opens.
    expect(texts(screen)).not.toContain(t.sportLabel);
    expect(screen.root.findAll((node) => node.props.testID === "search-query-filter-count")).toHaveLength(0);

    await openFilters(screen);
    await tapChip(screen, t.typeMatches);
    await tapChip(screen, "Football");
    expect(screen.root.findAll((node) => node.props.testID === "search-query-filter-count" && typeof node.type === "string")).toHaveLength(1);
    expect(screen.root.findAll((node) => node.props.accessibilityLabel === fill(t.filtersOpenCount, { n: 2 })).length).toBeGreaterThan(0);

    await act(async () => {
      screen.root.findAll((node) => node.props.testID === "search-filters-reset" && typeof node.props.onPress === "function")[0].props.onPress();
    });
    await settle();
    expect(screen.root.findAll((node) => node.props.testID === "search-query-filter-count")).toHaveLength(0);
  });

  it("clears the typed text with the x in the bar", async () => {
    let renderer: ReactTestRenderer | undefined;
    await act(async () => {
      renderer = create(withApp(<SearchScreen />, fakeApp({ stack: [{ name: "search" }] })));
    });
    if (!renderer) throw new Error("Search did not render");
    const screen = renderer;
    await act(async () => {
      screen.root.findAll((node) => node.props.testID === "search-query")[0].props.onChangeText("dri");
    });
    await act(async () => {
      screen.root.findAll((node) => node.props.testID === "search-query-clear" && typeof node.props.onPress === "function")[0].props.onPress();
    });
    expect(screen.root.findAll((node) => node.props.testID === "search-query")[0].props.value).toBe("");
  });
});

describe("SearchScreen navigation and player menu", () => {
  beforeEach(() => {
    Object.values(mocked).forEach((mock) => mock.mockReset());
    mocked.listMatches.mockResolvedValue([]);
    mocked.listAvailability.mockResolvedValue([]);
    mocked.listOfficialTeams.mockResolvedValue([]);
    mocked.searchVenues.mockResolvedValue({ items: [], page: 0, size: 20, totalItems: 0, hasNext: false });
    mocked.searchDiscoveries.mockResolvedValue([
      { type: "PLAYER", id: "p1", title: "Drilon Pr", username: "drilon_pr", subtitle: null, activitySlug: null, city: null, bio: null, mode: null, message: null, activitySlugs: [], availableFrom: null, availableUntil: null, platform: null, matchStartAt: null, matchEndAt: null, maxPlayers: null, participantCount: null, availableSpots: null },
    ]);
  });

  async function renderSearch(stack: Parameters<typeof fakeApp>[0] extends infer O ? (O extends { stack?: infer S } ? S : never) : never) {
    let renderer: ReactTestRenderer | undefined;
    await act(async () => {
      renderer = create(withApp(<SearchScreen />, fakeApp({ stack })));
    });
    if (!renderer) throw new Error("Search did not render");
    return renderer;
  }

  it("has a back arrow naming the parent when opened from Friends, and none as the Search tab", async () => {
    const pushed = await renderSearch([{ name: "profile" }, { name: "friends" }, { name: "search" }]);
    const backLabel = copy.ui.backTo.replace("{parent}", copy.nav.friends);
    const backButtons = (renderer: ReactTestRenderer) =>
      renderer.root.findAll((node) => node.props.accessibilityRole === "button" && typeof node.props.onPress === "function" && node.props.accessibilityLabel === backLabel);
    expect(backButtons(pushed).length).toBeGreaterThan(0);
    const tab = await renderSearch([{ name: "search" }]);
    expect(tab.root.findAll((node) => typeof node.props.accessibilityLabel === "string" && node.props.accessibilityLabel.startsWith(copy.ui.backTo.split("{")[0]))).toHaveLength(0);
  });

  it("opens a menu from the row's three dots instead of the report form", async () => {
    const renderer = await renderSearch([{ name: "search" }]);
    await act(async () => {
      renderer.root.findAll((node) => node.props.testID === "search-query")[0].props.onChangeText("dri");
    });
    await settle();
    await act(async () => {
      renderer.root.findAll((node) => node.props.testID === "search-player-p1-more" && typeof node.props.onPress === "function")[0].props.onPress();
    });
    const shown = texts(renderer);
    expect(shown).toEqual(expect.arrayContaining([copy.report, copy.blockUser]));
    expect(shown).not.toContain(copy.reportTitle);
    await act(async () => {
      renderer.root.findAll((node) => node.props.testID === "search-player-p1-report" && typeof node.props.onPress === "function")[0].props.onPress();
    });
    expect(texts(renderer)).toContain(copy.reportTitle);
  });
});

describe("search copy", () => {
  it("never doubles the quotation marks around a filter name in any language", () => {
    for (const locale of ["sq", "mk", "en"] as Locale[]) {
      const search = allCopy[locale].search;
      const label = search.removeFilter.replace("{filter}", search.queryFilter.replace("{q}", "zzzzqq"));
      expect([locale, label.match(/[«»“”„"]/g)?.length ?? 0]).toEqual([locale, 2]);
      const narrowest = search.emptyNarrowestOther.replace("{filter}", search.queryFilter.replace("{q}", "zzzzqq"));
      expect([locale, narrowest.match(/[«»“”„"]/g)?.length ?? 0]).toEqual([locale, 2]);
    }
  });
});
