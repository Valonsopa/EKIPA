import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { getCopy } from "@ekipa/i18n";
import * as api from "../../api";
import type { Match } from "../../api";
import { fakeApp, withApp } from "../../app/testing/fakeApp";
import { texts } from "../../moderation/testing/renderHelpers";
import { addDays, dayKey } from "../../lib/time";
import { MatchCreateScreen, validateMatchForm, type MatchForm } from "../MatchCreateScreen";

jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));

jest.mock("../../api", () => ({
  ...jest.requireActual("../../api"),
  createMatch: jest.fn(),
  fetchCountries: jest.fn(async () => [{ code: "MK", name: "North Macedonia", launch: true }]),
  fetchCities: jest.fn(async () => [{ id: "ohrid", countryCode: "MK", name: "Ohrid", nameEn: "Ohrid" }]),
}));

const createMatch = api.createMatch as jest.MockedFunction<typeof api.createMatch>;
const copy = getCopy("en");
// 17:00 in Skopje.
const NOW = new Date("2026-12-05T16:00:00Z");
const TODAY = dayKey(NOW);

function form(overrides: Partial<MatchForm> = {}): MatchForm {
  return {
    title: "Five-a-side",
    sport: "football",
    format: "5v5",
    capacity: "10",
    day: TODAY,
    hour: 20,
    minute: 0,
    durationMinutes: 90,
    city: "skopje",
    place: "",
    description: "",
    ...overrides,
  };
}

describe("validateMatchForm", () => {
  it("accepts a complete form", () => {
    expect(validateMatchForm(form(), "en", NOW)).toEqual({});
    expect(validateMatchForm(form({ city: null, otherCity: { id: "ohrid", name: "Ohrid", serverName: "Ohrid" } }), "en", NOW)).toEqual({});
  });

  it("names every field that breaks a rule", () => {
    const errors = validateMatchForm(form({ title: "ab", sport: null, capacity: "1", city: null }), "en", NOW);
    expect(errors).toEqual({
      title: copy.matchUi.titleShort,
      sport: copy.matchUi.sportRequired,
      capacity: copy.matchUi.capacityHelper,
      city: copy.matchUi.cityRequired,
    });
    expect(validateMatchForm(form({ capacity: "65" }), "en", NOW).capacity).toBe(copy.matchUi.capacityHelper);
    expect(validateMatchForm(form({ capacity: "7.5" }), "en", NOW).capacity).toBe(copy.matchUi.capacityHelper);
  });

  it("needs a start at least 15 minutes ahead and at most 30 days ahead", () => {
    // 17:00 now: 17:00 is too soon, 17:15 is fine.
    expect(validateMatchForm(form({ hour: 17, minute: 0 }), "en", NOW).start).toBe(copy.errors.matchStartTooSoon);
    expect(validateMatchForm(form({ hour: 17, minute: 15 }), "en", NOW).start).toBeUndefined();
    expect(validateMatchForm(form({ day: addDays(TODAY, 31) }), "en", NOW).start).toBe(copy.errors.matchStartTooFar);
  });

  it("limits the place and description lengths", () => {
    const errors = validateMatchForm(form({ place: "x".repeat(121), description: "y".repeat(501) }), "en", NOW);
    expect(errors.place).toBe(copy.errors.fieldTooLong);
    expect(errors.description).toBe(copy.errors.fieldTooLong);
  });
});

describe("MatchCreateScreen", () => {
  beforeEach(() => createMatch.mockReset());

  async function render(): Promise<{ renderer: ReactTestRenderer; push: jest.Mock }> {
    const push = jest.fn();
    let renderer: ReactTestRenderer | undefined;
    await act(async () => {
      renderer = create(withApp(<MatchCreateScreen now={NOW} />, fakeApp({ push, stack: [{ name: "home" }, { name: "matchCreate" }] })));
    });
    if (!renderer) throw new Error("Form did not render");
    return { renderer, push };
  }

  const byTestId = (renderer: ReactTestRenderer, testID: string) => renderer.root.findAll((node) => node.props.testID === testID && typeof node.props.onPress === "function")[0];

  it("keeps the submit button enabled and says what is missing on tap", async () => {
    const { renderer } = await render();
    const submit = byTestId(renderer, "match-create-submit");
    expect(submit.props.disabled).toBeFalsy();
    await act(async () => {
      submit.props.onPress();
    });
    expect(createMatch).not.toHaveBeenCalled();
    expect(texts(renderer)).toContain(copy.matchUi.titleShort);
  });

  it("creates a match in a catalog city beyond the pilot cities", async () => {
    createMatch.mockResolvedValue({ id: "new-match" } as Match);
    const { renderer } = await render();
    const title = renderer.root.findAll((node) => node.props.testID === "match-title-input")[0];
    await act(async () => title.props.onChangeText("Lakeside football"));
    await act(async () => byTestId(renderer, "match-city-OTHER").props.onPress());
    await act(async () => byTestId(renderer, "match-other-city-country-MK").props.onPress());
    await act(async () => byTestId(renderer, "match-other-city-list-ohrid").props.onPress());
    await act(async () => byTestId(renderer, "match-create-submit").props.onPress());
    expect(createMatch.mock.calls[0][0]).toEqual(expect.objectContaining({ city: "Ohrid" }));
  });

  it("sends the labelled fields with the capacity derived from the 5v5 football default", async () => {
    createMatch.mockResolvedValue({ id: "new-match" } as Match);
    const { renderer, push } = await render();
    const title = renderer.root.findAll((node) => node.props.testID === "match-title-input")[0];
    await act(async () => {
      title.props.onChangeText("Friday football");
    });
    await act(async () => {
      byTestId(renderer, "match-create-submit").props.onPress();
    });
    expect(createMatch).toHaveBeenCalledTimes(1);
    expect(createMatch.mock.calls[0][0]).toEqual(
      expect.objectContaining({ activitySlug: "football", title: "Friday football", maxPlayers: 10, city: "Skopje", format: "5v5" }),
    );
    expect(push).toHaveBeenCalledWith({ name: "matchDetail", matchId: "new-match" });
  });

  it("clears the title error as soon as the title is long enough, without another submit", async () => {
    const { renderer } = await render();
    await act(async () => {
      byTestId(renderer, "match-create-submit").props.onPress();
    });
    expect(texts(renderer)).toContain(copy.matchUi.titleShort);
    const title = renderer.root.findAll((node) => node.props.testID === "match-title-input")[0];
    await act(async () => {
      title.props.onChangeText("Friday football");
    });
    expect(texts(renderer)).not.toContain(copy.matchUi.titleShort);
    await act(async () => {
      title.props.onChangeText("ab");
    });
    // Only an already-shown error is re-checked: a field that has not been submitted yet stays quiet.
    expect(texts(renderer)).not.toContain(copy.matchUi.titleShort);
  });
});
