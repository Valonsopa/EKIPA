import { act, create } from "react-test-renderer";
import { fakeApp, withApp } from "../../app/testing/fakeApp";
import { ToastProvider } from "../../theme";
import { PlayerProfileScreen } from "../PlayerProfileScreen";
import * as api from "../../api";

jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));
jest.mock("../../api", () => ({
  ...jest.requireActual("../../api"),
  fetchPlayerProfile: jest.fn(),
  sendFriendRequest: jest.fn(async () => ({})),
}));
const mocked = api as jest.Mocked<typeof api>;

const base: api.PublicProfile = {
  id: "p1", username: "klea", displayName: "Klea", city: "Tirana", countryCode: "AL", bio: "Hi", relationship: "NONE",
  activitySlugs: [], activityRanks: [],
  details: { languages: ["sq"], interests: [], trainingFrequency: null, playFrequency: null, playStyle: "CASUAL", preferredDays: [], preferredTimes: [], fieldPrivacy: {}, activityPreferences: [] },
};

async function render() {
  let r: ReturnType<typeof create> | undefined;
  await act(async () => {
    r = create(withApp(<ToastProvider><PlayerProfileScreen playerId="p1" /></ToastProvider>, fakeApp({ stack: [{ name: "search" }, { name: "playerProfile", playerId: "p1" }] })));
  });
  return r!;
}
const byId = (r: ReturnType<typeof create>, id: string) => r.root.findAll((n) => n.props.testID === id && n.props.onPress);

describe("PlayerProfileScreen", () => {
  it("offers Add friend and sends the request, then reloads the state", async () => {
    mocked.fetchPlayerProfile.mockResolvedValueOnce(base).mockResolvedValueOnce({ ...base, relationship: "REQUEST_SENT" });
    const r = await render();
    await act(async () => byId(r, "player-add-friend")[0].props.onPress());
    expect(mocked.sendFriendRequest).toHaveBeenCalledWith("p1");
    expect(byId(r, "player-pending").length).toBeGreaterThan(0);
  });

  it("shows no friend or block actions on your own profile", async () => {
    mocked.fetchPlayerProfile.mockResolvedValue({ ...base, relationship: "SELF" });
    const r = await render();
    expect(byId(r, "player-add-friend")).toHaveLength(0);
    expect(byId(r, "player-block")).toHaveLength(0);
  });

  it("shows the neutral message for a hidden or missing profile", async () => {
    mocked.fetchPlayerProfile.mockRejectedValue(new Error("404"));
    const r = await render();
    expect(r.root.findAll((n) => n.props.testID === "player-profile-missing").length).toBeGreaterThan(0);
  });
});
