import { act, create } from "react-test-renderer";
import { getCopy } from "@ekipa/i18n";
import { fakeApp, withApp } from "../../app/testing/fakeApp";
import { ToastProvider } from "../../theme";
import { ProfileCompletionScreen, ProfileDetailsScreen } from "../ProfileDetailsScreens";
import * as api from "../../api";

jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));
jest.mock("../../api", () => ({
  ...jest.requireActual("../../api"),
  fetchProfileCompletion: jest.fn(),
  fetchMyProfileDetails: jest.fn(),
  updateMyProfileDetails: jest.fn(),
}));

const mocked = api as jest.Mocked<typeof api>;
const copy = getCopy("en");

const details: api.ProfileDetails = {
  languages: [], interests: [], trainingFrequency: null, playFrequency: null, playStyle: null,
  preferredDays: [], preferredTimes: [], fieldPrivacy: { schedule: "FRIENDS", frequency: "FRIENDS" }, activityPreferences: [],
};

async function render(node: React.ReactElement) {
  let renderer: ReturnType<typeof create> | undefined;
  await act(async () => {
    renderer = create(withApp(<ToastProvider>{node}</ToastProvider>, fakeApp({ stack: [{ name: "profile" }, { name: "profileCompletion" }] })));
  });
  return renderer!;
}

describe("profile completion and details", () => {
  it("shows the server percentage and a row per item", async () => {
    mocked.fetchProfileCompletion.mockResolvedValue({ percent: 45, items: [{ key: "bio", weight: 10, done: false }, { key: "languages", weight: 10, done: true }] });
    const r = await render(<ProfileCompletionScreen />);
    const texts = r.root.findAll((n) => typeof n.props.children === "string").map((n) => n.props.children);
    expect(texts).toContain(copy.profileUi.completion.title.replace("{percent}", "45"));
    expect(r.root.findAll((n) => n.props.testID === "completion-bio").length).toBeGreaterThan(0);
    expect(r.root.findAll((n) => n.props.accessibilityRole === "progressbar")[0].props.accessibilityValue.now).toBe(45);
  });

  it("saves chosen values and rolls back when saving fails", async () => {
    mocked.fetchMyProfileDetails.mockResolvedValue(details);
    mocked.updateMyProfileDetails.mockRejectedValueOnce(new Error("offline"));
    const r = await render(<ProfileDetailsScreen />);
    const style = r.root.findAll((n) => n.props.testID === "details-style-CASUAL" && n.props.onPress)[0];
    await act(async () => style.props.onPress());
    const save = r.root.findAll((n) => n.props.testID === "profile-details-save" && n.props.onPress)[0];
    await act(async () => save.props.onPress());
    expect(mocked.updateMyProfileDetails).toHaveBeenCalledWith(expect.objectContaining({ playStyle: "CASUAL" }));
    const casual = r.root.findAll((n) => n.props.testID === "details-style-CASUAL" && n.props.accessibilityState)[0];
    expect(casual.props.accessibilityState.selected).toBe(false); // rolled back to the stored value
  });
});
