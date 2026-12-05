import { Text } from "react-native";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { getCopy } from "@ekipa/i18n";
import * as api from "../../api";
import { fakeApp, withApp } from "../../app/testing/fakeApp";
import { flatten, pressable } from "../../moderation/testing/renderHelpers";
import { MatchesScreen } from "../MatchesScreen";

jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));

jest.mock("../../api", () => ({ ...jest.requireActual("../../api"), listMatches: jest.fn(), listMatchInvitations: jest.fn() }));

const copy = getCopy("en");
const t = copy.matchUi;

describe("MatchesScreen invitations at large text", () => {
  it("shows the whole invitation title and keeps the actions reachable (Jest's window is at 200% text)", async () => {
    (api.listMatches as jest.Mock).mockResolvedValue([]);
    (api.listMatchInvitations as jest.Mock).mockResolvedValue([
      {
        id: "i1",
        matchId: "m1",
        matchTitle: "Thursday five-a-side",
        activitySlug: "football",
        inviterUserId: "me",
        inviterUsername: "ardi",
        inviteeUserId: "u2",
        inviteeUsername: "arber_tr",
        status: "PENDING",
        incoming: false,
        expiresAt: "2026-12-10T10:00:00Z",
        createdAt: "2026-12-01T10:00:00Z",
        updatedAt: "2026-12-01T10:00:00Z",
      },
    ]);
    let renderer: ReactTestRenderer | undefined;
    await act(async () => {
      renderer = create(withApp(<MatchesScreen now={new Date("2026-12-05T10:00:00Z")} />, fakeApp()));
    });
    if (!renderer) throw new Error("Matches did not render");
    const title = renderer.root.findAllByType(Text).find((node) => flatten(node).includes("arber_tr"));
    expect(title).toBeDefined();
    expect(title?.props.numberOfLines).toBeUndefined();
    expect(pressable(renderer, t.cancelInvite)).toBeDefined();
  });
});
