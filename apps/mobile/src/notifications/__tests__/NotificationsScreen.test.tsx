import { act, create } from "react-test-renderer";
import { fakeApp, withApp } from "../../app/testing/fakeApp";
import { NotificationsScreen, routeForDeepLink } from "../NotificationsScreen";
import * as api from "../../api";

jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));
jest.mock("../../api", () => ({
  ...jest.requireActual("../../api"),
  fetchNotifications: jest.fn(),
  fetchNotificationPreferences: jest.fn(),
  saveNotificationPreferences: jest.fn(),
  markNotificationRead: jest.fn(async () => undefined),
  markAllNotificationsRead: jest.fn(async () => undefined),
}));
const m = api as jest.Mocked<typeof api>;
const ID = "11111111-2222-3333-4444-555555555555";
const prefs: api.NotificationPreferences = { messages: true, social: true, matches: true, quietStartHour: null, quietEndHour: null };

async function render() {
  let r: ReturnType<typeof create> | undefined;
  await act(async () => {
    r = create(withApp(<NotificationsScreen />, fakeApp({})));
  });
  return r!;
}
const press = (r: ReturnType<typeof create>, id: string) => r.root.findAll((n) => n.props.testID === id && n.props.onPress)[0];

describe("notifications", () => {
  it("accepts only known typed deep links with a real id", () => {
    expect(routeForDeepLink(`conversation:${ID}`)).toEqual({ name: "conversation", conversationId: ID });
    expect(routeForDeepLink(`player:${ID}`)).toEqual({ name: "playerProfile", playerId: ID });
    expect(routeForDeepLink("player:../../etc")).toBeNull();
    expect(routeForDeepLink(`https:${ID}`)).toBeNull();
    expect(routeForDeepLink("conversation")).toBeNull();
  });

  it("lists, marks read on open, and rolls back a preference the server refuses", async () => {
    m.fetchNotifications.mockResolvedValue({ unread: 1, items: [{ id: ID, kind: "MESSAGE", category: "MESSAGES", actorName: "Klea", deepLink: `conversation:${ID}`, createdAt: "2026-12-06T10:00:00Z", read: false }] });
    m.fetchNotificationPreferences.mockResolvedValue(prefs);
    m.saveNotificationPreferences.mockRejectedValue(new Error("nope"));
    const r = await render();
    await act(async () => press(r, `notification-${ID}`).props.onPress());
    expect(m.markNotificationRead).toHaveBeenCalledWith(ID);
    await act(async () => press(r, "pref-social").props.onPress());
    const social = r.root.findAll((n) => n.props.testID === "pref-social" && n.props.accessibilityState)[0];
    expect(social.props.accessibilityState.checked).toBe(true); // rolled back
  });

  it("shows the empty state", async () => {
    m.fetchNotifications.mockResolvedValue({ unread: 0, items: [] });
    m.fetchNotificationPreferences.mockResolvedValue(prefs);
    const r = await render();
    expect(r.root.findAll((n) => n.props.testID === "notifications-empty").length).toBeGreaterThan(0);
  });
});
