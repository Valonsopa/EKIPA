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

describe("MatchesScreen filters", () => {
  it("keeps the filters in a sheet behind the filter button and passes the chosen sport to the search", async () => {
    (api.listMatches as jest.Mock).mockReset().mockResolvedValue([]);
    (api.listMatchInvitations as jest.Mock).mockResolvedValue([]);
    let renderer: ReactTestRenderer | undefined;
    await act(async () => {
      renderer = create(withApp(<MatchesScreen now={new Date("2026-12-05T10:00:00Z")} />, fakeApp()));
    });
    if (!renderer) throw new Error("Matches did not render");
    const screen = renderer;
    const byId = (id: string) => screen.root.findAll((node) => node.props.testID === id && typeof node.props.onPress === "function")[0];
    // Nothing is counted at the start (Today is the default) and no chip sits on the page.
    expect(screen.root.findAll((node) => node.props.testID === "matches-search-filter-count")).toHaveLength(0);

    await act(async () => {
      byId("matches-search-filter-button").props.onPress();
    });
    await act(async () => {
      byId("matches-sport-football").props.onPress();
    });
    await act(async () => {
      byId("matches-toggle-open").props.onPress();
    });
    expect(screen.root.findAll((node) => node.props.testID === "matches-search-filter-count" && typeof node.type === "string")).toHaveLength(1);
    const lastCall = (api.listMatches as jest.Mock).mock.calls.at(-1)?.[0] as { activitySlug?: string; openOnly?: boolean };
    expect(lastCall.activitySlug).toBe("football");
    expect(lastCall.openOnly).toBe(true);

    await act(async () => {
      byId("matches-filters-reset").props.onPress();
    });
    expect(screen.root.findAll((node) => node.props.testID === "matches-search-filter-count")).toHaveLength(0);
  });
});
