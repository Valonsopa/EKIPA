import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { getCopy } from "@ekipa/i18n";
import { fakeApp, withApp } from "../../app/testing/fakeApp";
import { ChatsScreen } from "../ChatsScreen";
import { clearPortraitCache } from "../../profile/portrait";
import * as api from "../../api";

jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));
jest.mock("../../api", () => ({
  ...jest.requireActual("../../api"),
  listConversations: jest.fn(),
  listStories: jest.fn(),
  listFriends: jest.fn(),
  openConversation: jest.fn(),
  fetchPortraitDataUri: jest.fn(async () => null),
}));
const m = api as jest.Mocked<typeof api>;
const en = getCopy("en");

const message = (id: string, body: string, createdAt: string): api.ChatMessage => ({
  id,
  conversationId: id,
  senderId: "x",
  senderName: "Besa",
  body,
  clientId: id,
  createdAt,
});
const conversation = (id: string, title: string, unread: number, last: api.ChatMessage | null): api.Conversation => ({
  id,
  kind: "DIRECT",
  title,
  matchId: null,
  teamId: null,
  otherUserId: `u-${id}`,
  muted: false,
  unread,
  last,
});
const story = (id: string, seen: boolean): api.StoryItem => ({
  id,
  caption: null,
  matchId: null,
  matchTitle: null,
  width: 1080,
  height: 1080,
  createdAt: "2026-12-06T18:00:00Z",
  expiresAt: "2026-12-07T18:00:00Z",
  seen,
});

async function render(push = jest.fn()) {
  let r: ReactTestRenderer | undefined;
  await act(async () => {
    r = create(withApp(<ChatsScreen />, fakeApp({ push, stack: [{ name: "chats" }] })));
  });
  return r!;
}
const byId = (r: ReactTestRenderer, id: string) => r.root.findAll((n) => n.props.testID === id && typeof n.type !== "string")[0];

beforeEach(() => {
  clearPortraitCache();
  jest.clearAllMocks();
  m.listConversations.mockResolvedValue([
    conversation("c1", "Besa", 2, message("m1", "Ready for tonight?", "2026-12-06T19:00:00Z")),
    conversation("c2", "Drilon", 0, message("m2", "gg", "2026-12-05T10:00:00Z")),
  ]);
  m.listFriends.mockResolvedValue([
    { id: "f1", username: "besa", displayName: "Besa Krasniqi" },
    { id: "f2", username: "arta", displayName: "Arta" },
  ]);
  m.listStories.mockResolvedValue([
    { userId: "me", username: "ardi", displayName: "Ardi", you: true, allSeen: true, stories: [story("s0", true)] },
    { userId: "f2", username: "arta", displayName: "Arta", you: false, allSeen: false, stories: [story("s1", false)] },
    { userId: "f1", username: "besa", displayName: "Besa Krasniqi", you: false, allSeen: true, stories: [story("s2", true)] },
  ]);
});

describe("Chats tab", () => {
  it("lists chats newest first with unread ones marked", async () => {
    const r = await render();
    const rows = r.root.findAll((n) => typeof n.props.testID === "string" && /^chats-row-c\d$/.test(n.props.testID) && typeof n.type !== "string");
    expect([...new Set(rows.map((n) => n.props.testID as string))]).toEqual(["chats-row-c1", "chats-row-c2"]);
    expect(byId(r, "chats-row-c1-unread")).toBeDefined();
    expect(byId(r, "chats-row-c2-unread")).toBeUndefined();
    expect(byId(r, "chats-row-c1").props.accessibilityLabel).toContain(en.profileUi.chat.unread.replace("{n}", "2"));
    await act(async () => r.unmount());
  });

  it("shows story circles: mine first, new posts with a coloured ring", async () => {
    const push = jest.fn();
    const r = await render(push);
    expect(byId(r, "story-f2-fresh")).toBeDefined();
    expect(byId(r, "story-f1-fresh")).toBeUndefined();
    await act(async () => byId(r, "story-f2").props.onPress());
    expect(push).toHaveBeenCalledWith({ name: "storyViewer", userId: "f2" });
    await act(async () => byId(r, "story-add").props.onPress());
    expect(push).toHaveBeenCalledWith({ name: "storyCreate" });
    await act(async () => byId(r, "story-me").props.onPress());
    expect(push).toHaveBeenCalledWith({ name: "storyViewer", userId: "me" });
    await act(async () => r.unmount());
  });

  it("finds a friend and opens a direct chat", async () => {
    const push = jest.fn();
    m.openConversation.mockResolvedValue(conversation("c9", "Besa Krasniqi", 0, null));
    const r = await render(push);
    await act(async () => byId(r, "chats-search").props.onChangeText("bes"));
    expect(byId(r, "chats-friend-f1")).toBeDefined();
    expect(byId(r, "chats-friend-f2")).toBeUndefined();
    await act(async () => byId(r, "chats-friend-f1").props.onPress());
    expect(m.openConversation).toHaveBeenCalledWith({ kind: "DIRECT", userId: "f1" });
    expect(push).toHaveBeenCalledWith({ name: "conversation", conversationId: "c9", title: "Besa Krasniqi" });
    await act(async () => byId(r, "chats-search").props.onChangeText("zzz"));
    const texts = r.root.findAll((n) => typeof n.props.children === "string").map((n) => n.props.children as string);
    expect(texts).toContain(en.chats.noFriends);
    await act(async () => r.unmount());
  });
});
