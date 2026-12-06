import { act, create } from "react-test-renderer";
import { fakeApp, withApp } from "../../app/testing/fakeApp";
import { ToastProvider } from "../../theme";
import { PlayerProfileScreen, invitableMatches } from "../PlayerProfileScreen";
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
  listMatches: jest.fn(),
  inviteToMatch: jest.fn(async () => ({})),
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
const match = (over: Partial<api.Match>): api.Match => ({
  id: "m1", ownerId: "me", ownerUsername: "me", ownerDisplayName: "Me", activitySlug: "football", title: "Friday 5v5", description: null,
  startAt: "2999-01-01T18:00:00Z", endAt: "2999-01-01T19:00:00Z", maxPlayers: 10, participantCount: 1, availableSpots: 9,
  status: "OPEN", viewerStatus: "OWNER", offerExpiresAt: null, resultText: null, resultSubmittedAt: null, createdAt: "2026-01-01T00:00:00Z",
  ...over,
});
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

  it("keeps only upcoming matches the viewer organises", () => {
    const now = Date.parse("2026-12-06T12:00:00Z");
    const list = [
      match({ id: "a" }),
      match({ id: "b", viewerStatus: "PARTICIPANT" }),
      match({ id: "c", status: "CANCELLED" }),
      match({ id: "d", startAt: "2026-12-01T10:00:00Z" }),
    ];
    expect(invitableMatches(list, now).map((m) => m.id)).toEqual(["a"]);
  });

  it("invites a friend to a match the viewer organises", async () => {
    mocked.fetchPlayerProfile.mockResolvedValue({ ...base, relationship: "FRIENDS" });
    mocked.listMatches.mockResolvedValue([match({}), match({ id: "m2", viewerStatus: "PARTICIPANT" })]);
    const r = await render();
    await act(async () => byId(r, "player-invite-match")[0].props.onPress());
    expect(byId(r, "player-invite-m2")).toHaveLength(0);
    await act(async () => byId(r, "player-invite-m1")[0].props.onPress());
    expect(mocked.inviteToMatch).toHaveBeenCalledWith("m1", "p1");
    await act(async () => r.unmount());
  });

  it("explains when there is no match to invite to, and hides the action for non-friends", async () => {
    mocked.fetchPlayerProfile.mockResolvedValue({ ...base, relationship: "FRIENDS" });
    mocked.listMatches.mockResolvedValue([]);
    const r = await render();
    await act(async () => byId(r, "player-invite-match")[0].props.onPress());
    expect(r.root.findAll((n) => n.props.testID === "player-invite-none").length).toBeGreaterThan(0);
    mocked.fetchPlayerProfile.mockResolvedValue(base);
    const other = await render();
    expect(byId(other, "player-invite-match")).toHaveLength(0);
  });
});
