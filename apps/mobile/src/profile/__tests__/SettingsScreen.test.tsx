import { act, create } from "react-test-renderer";
import { fakeApp, withApp } from "../../app/testing/fakeApp";
import { SettingsScreen } from "../ProfileSubScreens";
import { getCopy } from "@ekipa/i18n";
import * as api from "../../api";

jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));
jest.mock("../../api", () => ({
  ...jest.requireActual("../../api"),
  fetchSocialSettings: jest.fn(),
  saveSocialSettings: jest.fn(),
}));
const m = api as jest.Mocked<typeof api>;

async function render() {
  let r: ReturnType<typeof create> | undefined;
  await act(async () => {
    r = create(withApp(<SettingsScreen />, fakeApp({})));
  });
  return r!;
}
const find = (r: ReturnType<typeof create>, id: string) => r.root.findAll((n) => n.props.testID === id);

describe("settings", () => {
  it("shows the friend-request switch only once the server value is known, and rolls back a refused save", async () => {
    m.fetchSocialSettings.mockResolvedValue({ friendRequestsOpen: true });
    m.saveSocialSettings.mockRejectedValue(new Error("nope"));
    const r = await render();
    expect(find(r, "settings-friend-requests").length).toBeGreaterThan(0);
    const chip = (label: string) => r.root.findAll((n) => n.props.label === label && typeof n.props.onPress === "function")[0];
    await act(async () => chip(getCopy("en").profileUi.settingsHub.friendRequestsOff).props.onPress());
    expect(m.saveSocialSettings).toHaveBeenCalledWith({ friendRequestsOpen: false });
    const open = r.root.findAll((n) => n.props.label === getCopy("en").profileUi.settingsHub.friendRequestsOn && n.props.selected !== undefined)[0];
    expect(open.props.selected).toBe(true); // rolled back
    await act(async () => r.unmount());
  });

  it("hides the switch when the value cannot be loaded", async () => {
    m.fetchSocialSettings.mockRejectedValue(new Error("offline"));
    const r = await render();
    expect(find(r, "settings-friend-requests")).toHaveLength(0);
    expect(find(r, "settings-notifications").length).toBeGreaterThan(0);
    await act(async () => r.unmount());
  });
});
