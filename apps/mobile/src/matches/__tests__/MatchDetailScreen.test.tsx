import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { getCopy } from "@ekipa/i18n";
import * as api from "../../api";
import type { Match, MatchParticipant } from "../../api";
import { fakeApp, withApp } from "../../app/testing/fakeApp";
import { pressable, texts } from "../../moderation/testing/renderHelpers";
import { MatchDetailScreen } from "../MatchDetailScreen";

jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));

jest.mock("../../api", () => ({
  ...jest.requireActual("../../api"),
  getMatch: jest.fn(),
  joinMatch: jest.fn(),
  listMatchParticipants: jest.fn(),
  listFriends: jest.fn(),
}));

const mocked = {
  getMatch: api.getMatch as jest.MockedFunction<typeof api.getMatch>,
  joinMatch: api.joinMatch as jest.MockedFunction<typeof api.joinMatch>,
  listMatchParticipants: api.listMatchParticipants as jest.MockedFunction<typeof api.listMatchParticipants>,
  listFriends: api.listFriends as jest.MockedFunction<typeof api.listFriends>,
};
const copy = getCopy("en");
const t = copy.matchUi;
const NOW = new Date("2026-12-05T10:00:00Z");

function match(overrides: Partial<Match> = {}): Match {
  return {
    id: "m1",
    ownerId: "owner",
    ownerUsername: "besa",
    ownerDisplayName: "Besa",
    activitySlug: "football",
    title: "Five-a-side",
    description: null,
    startAt: "2026-12-05T19:00:00Z",
    endAt: "2026-12-05T20:30:00Z",
    maxPlayers: 10,
    participantCount: 2,
    availableSpots: 8,
    status: "OPEN",
    viewerStatus: "NONE",
    offerExpiresAt: null,
    resultText: null,
    resultSubmittedAt: null,
    createdAt: "2026-12-01T10:00:00Z",
    city: "Skopje",
    place: "City park",
    format: "5v5",
    ...overrides,
  };
}

function person(userId: string, displayName: string): MatchParticipant {
  return { userId, username: displayName.toLowerCase(), displayName, joinedAt: "2026-12-02T10:00:00Z", checkedInAt: null };
}

async function render(push = jest.fn()): Promise<ReactTestRenderer> {
  let renderer: ReactTestRenderer | undefined;
  await act(async () => {
    renderer = create(withApp(<MatchDetailScreen matchId="m1" now={NOW} />, fakeApp({ push })));
  });
  if (!renderer) throw new Error("Match detail did not render");
  return renderer;
}

describe("MatchDetailScreen", () => {
  beforeEach(() => {
    Object.values(mocked).forEach((mock) => mock.mockReset());
    mocked.listFriends.mockResolvedValue([]);
  });

  it("lists the players to someone who does not own the match", async () => {
    mocked.getMatch.mockResolvedValue(match());
    mocked.listMatchParticipants.mockResolvedValue([person("a", "Besa"), person("b", "Drilon")]);
    const renderer = await render();
    expect(texts(renderer)).toEqual(expect.arrayContaining(["Besa", "Drilon"]));
    expect(texts(renderer)).not.toContain(t.noPlayers);
  });

  it("shows my own row once I have joined, even when the roster call returned nothing", async () => {
    mocked.getMatch.mockResolvedValue(match({ viewerStatus: "PARTICIPANT", participantCount: 3 }));
    mocked.listMatchParticipants.mockRejectedValue(new api.ApiError("Not found", 404, "NOT_FOUND"));
    const renderer = await render();
    expect(texts(renderer)).toContain("Ardi");
    expect(texts(renderer)).not.toContain(t.noPlayers);
  });

  it("offers an Add this sport action that opens My sports when the join is refused for that reason", async () => {
    mocked.getMatch.mockResolvedValue(match());
    mocked.listMatchParticipants.mockResolvedValue([]);
    mocked.joinMatch.mockRejectedValue(new api.ApiError("Conflict", 409, "ACTIVITY_NOT_ON_PROFILE"));
    const push = jest.fn();
    const renderer = await render(push);
    await act(async () => {
      pressable(renderer, t.join).props.onPress();
    });
    expect(texts(renderer)).toContain(copy.errors.activityNotOnProfile);
    await act(async () => {
      pressable(renderer, t.addSportAction).props.onPress();
    });
    expect(push).toHaveBeenCalledWith({ name: "profileSports" });
  });

  it("does not offer Add this sport for other join errors", async () => {
    mocked.getMatch.mockResolvedValue(match());
    mocked.listMatchParticipants.mockResolvedValue([]);
    mocked.joinMatch.mockRejectedValue(new api.ApiError("Conflict", 409, "MATCH_FULL"));
    const renderer = await render();
    await act(async () => {
      pressable(renderer, t.join).props.onPress();
    });
    expect(texts(renderer)).toContain(copy.errors.matchFull);
    expect(texts(renderer)).not.toContain(t.addSportAction);
  });
});
