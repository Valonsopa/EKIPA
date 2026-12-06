import { act, create } from "react-test-renderer";
import { getCopy } from "@ekipa/i18n";
import { fakeApp, withApp } from "../../app/testing/fakeApp";
import { ApiError } from "../../api";
import * as api from "../../api";
import { ReadyToPlayToggle } from "../ReadyToPlayToggle";
import { AccessibilityInfo } from "react-native";

jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));
jest.mock("../../api", () => ({
  ...jest.requireActual("../../api"),
  fetchReadyToPlay: jest.fn(),
  fetchFriendsReady: jest.fn(),
  startReadyToPlay: jest.fn(),
  stopReadyToPlay: jest.fn(),
}));
const m = api as jest.Mocked<typeof api>;
const copy = getCopy("en").home.ready;
const off: api.ReadyToPlay = { active: false, availabilityId: null, activitySlug: null, expiresAt: null, allowedDurationMinutes: [60, 120, 240, 480], defaultDurationMinutes: 120 };
const on: api.ReadyToPlay = { ...off, active: true, availabilityId: "a1", activitySlug: "football", expiresAt: "2026-12-06T20:00:00Z" };

const mounted: ReturnType<typeof create>[] = [];
afterEach(() => {
  for (const r of mounted.splice(0)) act(() => r.unmount());
});

async function render() {
  let r: ReturnType<typeof create> | undefined;
  await act(async () => {
    r = create(withApp(<ReadyToPlayToggle />, fakeApp({})));
  });
  mounted.push(r!);
  return r!;
}
const sw = (r: ReturnType<typeof create>) => r.root.findAll((n) => n.props.testID === "ready-toggle-switch" && n.props.onPress)[0];

describe("ReadyToPlayToggle", () => {
  beforeEach(() => {
    m.fetchFriendsReady.mockResolvedValue([]);
    jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(false);
  });

  it("starts off, switches on with the default duration and shows the glow", async () => {
    m.fetchReadyToPlay.mockResolvedValue(off);
    m.startReadyToPlay.mockResolvedValue(on);
    const r = await render();
    expect(sw(r).props.accessibilityLabel).toBe(copy.off);
    expect(sw(r).props.accessibilityState.checked).toBe(false);
    await act(async () => sw(r).props.onPress());
    expect(m.startReadyToPlay).toHaveBeenCalledWith(120);
    expect(sw(r).props.accessibilityLabel).toBe(copy.on);
    expect(r.root.findAll((n) => n.props.testID === "ready-toggle-glow").length).toBeGreaterThan(0);
  });

  it("keeps the old state and says so when the server refuses", async () => {
    m.fetchReadyToPlay.mockResolvedValue(off);
    m.startReadyToPlay.mockRejectedValue(new ApiError("no sport", 422));
    const r = await render();
    await act(async () => sw(r).props.onPress());
    expect(sw(r).props.accessibilityState.checked).toBe(false);
    const texts = r.root.findAll((n) => typeof n.props.children === "string").map((n) => n.props.children);
    expect(texts).toContain(copy.noSport);
  });

  it("switches off through the server", async () => {
    m.fetchReadyToPlay.mockResolvedValue(on);
    m.stopReadyToPlay.mockResolvedValue(off);
    const r = await render();
    await act(async () => sw(r).props.onPress());
    expect(m.stopReadyToPlay).toHaveBeenCalled();
    expect(sw(r).props.accessibilityState.checked).toBe(false);
  });

  it("has all strings in every language", () => {
    for (const l of ["sq", "mk", "en"] as const) {
      for (const v of Object.values(getCopy(l).home.ready)) expect(v.length).toBeGreaterThan(1);
    }
  });
});
