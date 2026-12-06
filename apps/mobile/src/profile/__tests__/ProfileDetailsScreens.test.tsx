import { act, create } from "react-test-renderer";
import { getCopy } from "@ekipa/i18n";
import { fakeApp, withApp, TEST_PROFILE } from "../../app/testing/fakeApp";
import { ToastProvider } from "../../theme";
import { ProfileCompletionScreen, ProfileDetailsScreen, parseYears, splitList } from "../ProfileDetailsScreens";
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

  it("splits comma lists and checks experience years", () => {
    expect(splitList(" tournaments, , morning training ,x", 10)).toEqual(["tournaments", "morning training", "x"]);
    expect(splitList("a,b,c,d,e,f", 5)).toHaveLength(5);
    expect(splitList("a".repeat(40), 1)[0]).toHaveLength(30);
    expect(parseYears("")).toBeNull();
    expect(parseYears(" 7 ")).toBe(7);
    expect(parseYears("61")).toBe("invalid");
    expect(parseYears("-1")).toBe("invalid");
    expect(parseYears("2.5")).toBe("invalid");
  });

  it("edits interests, training and the level for each of your sports", async () => {
    mocked.updateMyProfileDetails.mockReset();
    mocked.fetchMyProfileDetails.mockResolvedValue({
      ...details,
      interests: ["tournaments"],
      activityPreferences: [{ activitySlug: "football", skillLevel: "BEGINNER", experienceYears: 2, positions: ["GK"] }],
    });
    mocked.updateMyProfileDetails.mockImplementation(async (input) => ({ ...details, ...input }) as api.ProfileDetails);
    let r: ReturnType<typeof create> | undefined;
    await act(async () => {
      r = create(withApp(<ToastProvider><ProfileDetailsScreen /></ToastProvider>, fakeApp({ me: TEST_PROFILE, stack: [{ name: "profile" }, { name: "profileDetails" }] })));
    });
    const find = (id: string, prop: string) => r!.root.findAll((n) => n.props.testID === id && n.props[prop])[0];
    expect(find("details-interests", "onChangeText").props.value).toBe("tournaments");
    await act(async () => find("details-interests", "onChangeText").props.onChangeText("tournaments, futsal"));
    await act(async () => find("details-training-WEEKLY_1_2", "onPress").props.onPress());
    await act(async () => find("details-skill-football-ADVANCED", "onPress").props.onPress());
    await act(async () => find("details-years-football", "onChangeText").props.onChangeText("99"));
    await act(async () => find("profile-details-save", "onPress").props.onPress());
    expect(mocked.updateMyProfileDetails).not.toHaveBeenCalled(); // 99 years is refused before sending
    expect(find("details-years-football", "onChangeText").props.error).toBe(copy.profileUi.completion.invalidYears);
    await act(async () => find("details-years-football", "onChangeText").props.onChangeText("8"));
    await act(async () => find("profile-details-save", "onPress").props.onPress());
    expect(mocked.updateMyProfileDetails).toHaveBeenCalledWith(expect.objectContaining({
      interests: ["tournaments", "futsal"],
      trainingFrequency: "WEEKLY_1_2",
      activityPreferences: [{ activitySlug: "football", skillLevel: "ADVANCED", experienceYears: 8, positions: ["GK"] }],
    }));
    await act(async () => r!.unmount());
  });
});
