import { act, create, type ReactTestInstance, type ReactTestRenderer } from "react-test-renderer";
import { Text, TextInput } from "react-native";
import { getCopy } from "@ekipa/i18n";
import * as api from "../../api";
import type { Activity, Venue, VenuePage } from "../../api";
import { VENUE_PAGE_SIZE, VenueSearchScreen } from "../VenueSearchScreen";

jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));

jest.mock("../../api", () => ({
  ...jest.requireActual("../../api"),
  searchVenues: jest.fn(),
}));

const searchVenues = api.searchVenues as jest.MockedFunction<typeof api.searchVenues>;
const copy = getCopy("en");

const activities: Activity[] = [
  { slug: "football", name: "Football", description: "", iconKey: "football", pilot: true, formats: [] },
  { slug: "basketball", name: "Basketball", description: "", iconKey: "basketball", pilot: false, formats: [] },
];

function venue(overrides: Partial<Venue>): Venue {
  return {
    id: "venue-1",
    name: "Arena Karposh",
    city: "Skopje",
    address: "Main street 1",
    latitude: null,
    longitude: null,
    activitySlugs: ["football"],
    ...overrides,
  };
}

function page(items: Venue[], extra: Partial<VenuePage> = {}): VenuePage {
  return { items, page: 0, size: VENUE_PAGE_SIZE, totalItems: items.length, hasNext: false, ...extra };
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

async function render(): Promise<ReactTestRenderer> {
  let renderer: ReactTestRenderer | undefined;
  await act(async () => {
    renderer = create(
      <VenueSearchScreen
        locale="en"
        activities={activities}
        back={{ onPress: jest.fn(), accessibilityLabel: "Back to Home" }}
        onSessionExpired={jest.fn()}
      />,
    );
  });
  if (!renderer) throw new Error("Screen did not render");
  return renderer;
}

describe("VenueSearchScreen", () => {
  beforeEach(() => {
    searchVenues.mockReset();
  });

  it("renders venues with their address, city and activity names", async () => {
    searchVenues.mockResolvedValue(
      page([
        venue({}),
        venue({ id: "venue-2", name: "Sports Hall Center", address: "Hall road 2", city: "Tetovo", activitySlugs: ["basketball", "football"] }),
      ]),
    );
    const renderer = await render();

    expect(searchVenues).toHaveBeenCalledWith(expect.objectContaining({ page: 0, size: VENUE_PAGE_SIZE }));
    const shown = texts(renderer);
    expect(shown).toEqual(
      expect.arrayContaining([
        copy.venueSearchTitle,
        copy.venueResultCountOther.replace("{count}", "2"),
        "Arena Karposh",
        "Main street 1 · Skopje",
        "Football",
        "Sports Hall Center",
        "Hall road 2 · Tetovo",
        "Basketball · Football",
      ]),
    );
    expect(shown).not.toContain(copy.venueSearchEmpty);
  });

  it("shows the empty state when no venue matches", async () => {
    searchVenues.mockResolvedValue(page([]));
    const renderer = await render();
    expect(texts(renderer)).toContain(copy.venueSearchEmpty);
    expect(texts(renderer)).not.toContain(copy.venueLoadMore);
  });

  it("searches with the typed name and city and loads the next page", async () => {
    searchVenues.mockResolvedValue(page([]));
    const renderer = await render();
    const [nameInput] = renderer.root.findAllByType(TextInput);
    await act(async () => {
      nameInput.props.onChangeText("arena");
    });
    await act(async () => {
      button(renderer, "Skopje", "radio").props.onPress();
    });

    searchVenues.mockResolvedValueOnce(page([venue({})], { hasNext: true, totalItems: 2 }));
    await act(async () => {
      button(renderer, copy.searchButton).props.onPress();
    });
    expect(searchVenues).toHaveBeenLastCalledWith(
      expect.objectContaining({ query: "arena", city: "Skopje", page: 0 }),
    );

    searchVenues.mockResolvedValueOnce(page([venue({ id: "venue-3", name: "Arena Two" })], { page: 1, totalItems: 2 }));
    await act(async () => {
      button(renderer, copy.venueLoadMore).props.onPress();
    });
    expect(searchVenues).toHaveBeenLastCalledWith(expect.objectContaining({ query: "arena", page: 1 }));
    expect(texts(renderer)).toEqual(expect.arrayContaining(["Arena Karposh", "Arena Two"]));
    expect(texts(renderer)).not.toContain(copy.venueLoadMore);
  });

  it("shows an error when venues cannot be loaded", async () => {
    searchVenues.mockRejectedValue(new Error("network"));
    const renderer = await render();
    expect(texts(renderer)).toContain(copy.venueSearchError);
  });
});

describe("VenueSearchScreen empty state", () => {
  it("offers a way forward: clear the filters, or create a match without a venue", async () => {
    searchVenues.mockResolvedValue(page([]));
    const onCreateWithoutVenue = jest.fn();
    let renderer: ReactTestRenderer | undefined;
    await act(async () => {
      renderer = create(
        <VenueSearchScreen
          locale="en"
          activities={activities}
          back={{ onPress: jest.fn(), accessibilityLabel: "Back to Home" }}
          onSessionExpired={jest.fn()}
          initialCity="tirana"
          onCreateWithoutVenue={onCreateWithoutVenue}
        />,
      );
    });
    if (!renderer) throw new Error("Screen did not render");
    expect(texts(renderer)).toContain(copy.venueSearchEmpty);
    await act(async () => {
      button(renderer as ReactTestRenderer, copy.home.createMatch).props.onPress();
    });
    expect(onCreateWithoutVenue).toHaveBeenCalled();
    searchVenues.mockClear();
    await act(async () => {
      button(renderer as ReactTestRenderer, copy.ui.clearFilters).props.onPress();
    });
    expect(searchVenues.mock.calls[0][0]).toEqual(expect.objectContaining({ city: undefined }));
  });
});
