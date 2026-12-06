import { act, create } from "react-test-renderer";
import { getCopy } from "@ekipa/i18n";
import { fakeApp, withApp, TEST_PROFILE } from "../../app/testing/fakeApp";
import { ConversationScreen, InboxScreen } from "../MessageScreens";
import * as api from "../../api";

jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));
jest.mock("../../api", () => ({
  ...jest.requireActual("../../api"),
  listConversations: jest.fn(),
  listMessages: jest.fn(),
  sendChatMessage: jest.fn(),
  markConversationRead: jest.fn(async () => undefined),
  muteConversation: jest.fn(async () => undefined),
  openMessageSocket: jest.fn(() => ({ subscribe: jest.fn(), close: jest.fn() })),
}));
const m = api as jest.Mocked<typeof api>;
const t = getCopy("en").profileUi.chat;

const msg = (clientId: string, body: string, sender = "other"): api.ChatMessage => ({
  id: clientId, conversationId: "c1", senderId: sender, senderName: sender, body, clientId, createdAt: "2026-12-06T10:00:00Z",
});

async function render(node: React.ReactElement) {
  let r: ReturnType<typeof create> | undefined;
  await act(async () => {
    r = create(withApp(node, fakeApp({ me: TEST_PROFILE })));
  });
  return r!;
}
const byId = (r: ReturnType<typeof create>, id: string) => r.root.findAll((n) => n.props.testID === id);

describe("messaging screens", () => {
  it("lists conversations with unread counts and filters by kind", async () => {
    m.listConversations.mockResolvedValue([
      { id: "c1", kind: "DIRECT", title: "Klea", matchId: null, teamId: null, otherUserId: "u2", muted: false, unread: 2, last: msg("x", "hi") },
    ]);
    const r = await render(<InboxScreen />);
    expect(byId(r, "inbox-row-c1").length).toBeGreaterThan(0);
    await act(async () => r.root.findAll((n) => n.props.testID === "inbox-filter-MATCH" && n.props.onPress)[0].props.onPress());
    expect(m.listConversations).toHaveBeenLastCalledWith("MATCH");
  });

  it("shows the empty inbox state", async () => {
    m.listConversations.mockResolvedValue([]);
    const r = await render(<InboxScreen />);
    expect(byId(r, "inbox-empty").length).toBeGreaterThan(0);
  });

  it("sends optimistically, keeps a failed message for retry with the same client id, then delivers once", async () => {
    m.listMessages.mockResolvedValue([msg("h1", "welcome")]);
    m.sendChatMessage.mockRejectedValueOnce(new Error("offline")).mockImplementation(async (_c, body, clientId) => ({ ...msg(clientId, body, TEST_PROFILE.id) }));
    const r = await render(<ConversationScreen conversationId="c1" title="Klea" />);
    await act(async () => byId(r, "chat-input").find((n) => n.props.onChangeText)?.props.onChangeText("see you at 8"));
    await act(async () => byId(r, "chat-send").find((n) => n.props.onPress)?.props.onPress());
    const firstClientId = m.sendChatMessage.mock.calls[0][2];
    const failed = byId(r, `chat-message-${firstClientId}`).find((n) => n.props.onPress);
    expect(failed?.props.disabled).toBe(false); // failed rows can be tapped to retry
    await act(async () => failed?.props.onPress());
    expect(m.sendChatMessage.mock.calls[1][2]).toBe(firstClientId); // retry is idempotent on the server
    const texts = r.root.findAll((n) => typeof n.props.children === "string").map((n) => n.props.children);
    expect(texts).not.toContain(t.retry);
  });

  it("reports a single received message (not the whole person) and never offers it on your own messages", async () => {
    m.listMessages.mockResolvedValue([{ ...msg("h1", "rude"), id: "msg-1" }, msg("h2", "mine", TEST_PROFILE.id)]);
    const r = await render(<ConversationScreen conversationId="c1" title="Klea" />);
    const theirs = byId(r, "chat-message-h1").find((n) => n.props.onLongPress);
    expect(byId(r, "chat-message-h2").find((n) => n.props.onLongPress)).toBeUndefined();
    await act(async () => theirs?.props.onLongPress());
    const form = r.root.findAll((n) => n.props.targetType === "MESSAGE");
    expect(form.length).toBeGreaterThan(0);
    expect(form[0].props.targetId).toBe("msg-1");
  });

  it("has the chat strings in every language", () => {
    for (const l of ["sq", "mk", "en"] as const) {
      const c = getCopy(l).profileUi.chat;
      for (const v of [c.inboxTitle, c.empty, c.placeholder, c.send, c.retry, c.offline, c.noAccess, c.message, c.matchChat]) expect(v.length).toBeGreaterThan(1);
    }
  });
});
