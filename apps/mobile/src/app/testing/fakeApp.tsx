import type { ReactElement } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import type { Activity, Profile } from "../../api";
import { AppContext, type AppContextValue } from "../AppContext";

export const TEST_ACTIVITIES: Activity[] = [
  { slug: "football", name: "Football", description: "", iconKey: "football", pilot: true, formats: [{ code: "5v5", name: "5v5" }] },
  { slug: "basketball", name: "Basketball", description: "", iconKey: "basketball", pilot: true, formats: [{ code: "3v3", name: "3v3" }] },
];

export const TEST_PROFILE: Profile = {
  id: "me",
  username: "ardi",
  displayName: "Ardi",
  city: "Skopje",
  bio: null,
  locale: "en",
  visibility: "PUBLIC",
  emailVerified: true,
  activitySlugs: ["football"],
  activityRanks: [],
};

/** A signed-in app context for screen tests; override any field. */
export function fakeApp(overrides: Partial<AppContextValue> = {}): AppContextValue {
  return {
    locale: "en",
    setLocale: jest.fn(),
    activities: TEST_ACTIVITIES,
    me: TEST_PROFILE,
    refreshMe: jest.fn(async () => undefined),
    city: "skopje",
    setCity: jest.fn(),
    push: jest.fn(),
    back: jest.fn(),
    goTab: jest.fn(),
    stack: [{ name: "home" }],
    onSessionExpired: jest.fn(),
    signOut: jest.fn(async () => undefined),
    ...overrides,
  };
}

const METRICS = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };

/** Wraps a screen in safe-area metrics and the given app context. */
export function withApp(element: ReactElement, value: AppContextValue = fakeApp()): ReactElement {
  return (
    <SafeAreaProvider initialMetrics={METRICS}>
      <AppContext.Provider value={value}>{element}</AppContext.Provider>
    </SafeAreaProvider>
  );
}
