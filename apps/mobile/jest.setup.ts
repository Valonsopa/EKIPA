// Safe-area insets come from a native module; the library's own Jest mock provides zero insets and a
// working SafeAreaProvider (tests can pass initialMetrics to simulate a notch).
jest.mock("react-native-safe-area-context", () =>
  jest.requireActual("react-native-safe-area-context/jest/mock").default,
);
