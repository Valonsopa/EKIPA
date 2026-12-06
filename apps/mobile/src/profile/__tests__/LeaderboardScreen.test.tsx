import { act, create } from "react-test-renderer";
import { getCopy } from "@ekipa/i18n";
import { fakeApp, withApp } from "../../app/testing/fakeApp";
import { LeaderboardScreen } from "../LeaderboardScreen";
import * as api from "../../api";

jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));
jest.mock("../../api", () => ({ ...jest.requireActual("../../api"), fetchXpLeaderboard: jest.fn() }));
const m = api as jest.Mocked<typeof api>;
const t = getCopy("en").profileUi.xp;
const e = (rank: number, id: string, xp: number, you = false): api.XpEntry => ({ rank, userId: id, username: id, displayName: id.toUpperCase(), xp, you });

async function render() {
  let r: ReturnType<typeof create> | undefined;
  await act(async () => {
    r = create(withApp(<LeaderboardScreen />, fakeApp({})));
  });
  return r!;
}

describe("LeaderboardScreen", () => {
  it("shows a podium for three or more, my position, and reloads when the scope changes", async () => {
    m.fetchXpLeaderboard.mockResolvedValue({ scope: "global", window: "all", activity: null, podium: true, entries: [e(1, "a", 60), e(2, "b", 40), e(3, "c", 20, true)], me: e(3, "c", 20, true) });
    const r = await render();
    expect(r.root.findAll((n) => n.props.testID === "xp-podium").length).toBeGreaterThan(0);
    const texts = r.root.findAll((n) => typeof n.props.children === "string").map((n) => n.props.children);
    expect(texts).toContain(t.yourPosition.replace("{rank}", "3").replace("{xp}", "20"));
    await act(async () => r.root.findAll((n) => n.props.testID === "xp-scope-friends" && n.props.onPress)[0].props.onPress());
    expect(m.fetchXpLeaderboard).toHaveBeenLastCalledWith("friends", "all");
  });

  it("shows the empty state when nobody has XP yet", async () => {
    m.fetchXpLeaderboard.mockResolvedValue({ scope: "global", window: "all", activity: null, podium: false, entries: [], me: null });
    const r = await render();
    expect(r.root.findAll((n) => n.props.testID === "xp-empty").length).toBeGreaterThan(0);
  });
});
