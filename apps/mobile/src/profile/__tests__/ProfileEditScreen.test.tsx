import { act, create } from "react-test-renderer";
import { getCopy } from "@ekipa/i18n";
import { fakeApp, withApp, TEST_PROFILE } from "../../app/testing/fakeApp";
import { ToastProvider } from "../../theme";
import { ProfileEditScreen } from "../ProfileSubScreens";

jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));

const copy = getCopy("en");

describe("ProfileEditScreen city", () => {
  it("starts with the city chosen on Home when the profile has none", async () => {
    let renderer: ReturnType<typeof create> | undefined;
    await act(async () => {
      renderer = create(
        withApp(
          <ToastProvider>
            <ProfileEditScreen />
          </ToastProvider>,
          fakeApp({ me: { ...TEST_PROFILE, city: null }, city: "tirana", stack: [{ name: "profile" }, { name: "profileEdit" }] }),
        ),
      );
    });
    const selected = renderer?.root.findAll(
      (node) => node.props.accessibilityRole === "radio" && node.props.accessibilityState?.selected === true && node.props.accessibilityLabel === copy.cities.tirana,
    );
    expect(selected?.length).toBeGreaterThan(0);
  });
});
