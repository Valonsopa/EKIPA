import { BackHandler } from "react-native";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { getCopy } from "@ekipa/i18n";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { ToastProvider } from "../../theme";
import { texts } from "../../moderation/testing/renderHelpers";
import { AuthFlow, PASSWORD_MIN, isAtLeast18 } from "../AuthScreen";

jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));

const copy = getCopy("en");
const t = copy.auth;
const METRICS = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };

let handlers: Array<() => boolean>;

beforeEach(() => {
  handlers = [];
  jest.spyOn(BackHandler, "addEventListener").mockImplementation((_event, handler) => {
    handlers.push(handler as () => boolean);
    return { remove: () => { handlers = handlers.filter((item) => item !== handler); } };
  });
});
afterEach(() => jest.restoreAllMocks());

async function render(initialStep: Parameters<typeof AuthFlow>[0]["initialStep"] = "signIn"): Promise<ReactTestRenderer> {
  let renderer: ReactTestRenderer | undefined;
  await act(async () => {
    renderer = create(
      <SafeAreaProvider initialMetrics={METRICS}>
        <ToastProvider>
          <AuthFlow locale="en" onChangeLocale={jest.fn()} onSignedIn={jest.fn()} initialStep={initialStep} />
        </ToastProvider>
      </SafeAreaProvider>,
    );
  });
  if (!renderer) throw new Error("Auth did not render");
  return renderer;
}

const field = (renderer: ReactTestRenderer, testID: string) => renderer.root.findAll((node) => node.props.testID === `${testID}-input`)[0];
const press = (renderer: ReactTestRenderer, testID: string) => renderer.root.findAll((node) => node.props.testID === testID && typeof node.props.onPress === "function")[0];

describe("AuthFlow", () => {
  it("clears the email and password errors as soon as the fields are corrected", async () => {
    const renderer = await render("signIn");
    await act(async () => {
      press(renderer, "sign-in-submit").props.onPress();
    });
    expect(texts(renderer)).toEqual(expect.arrayContaining([t.emailInvalid, copy.errors.fieldRequired]));

    await act(async () => {
      field(renderer, "sign-in-email").props.onChangeText("ardi@example.test");
    });
    expect(texts(renderer)).not.toContain(t.emailInvalid);
    expect(texts(renderer)).toContain(copy.errors.fieldRequired);

    await act(async () => {
      field(renderer, "sign-in-password").props.onChangeText("x");
    });
    expect(texts(renderer)).not.toContain(copy.errors.fieldRequired);
  });

  it("clears the sign-up errors field by field", async () => {
    const renderer = await render("signUp");
    await act(async () => {
      press(renderer, "sign-up-submit").props.onPress();
    });
    expect(texts(renderer)).toEqual(expect.arrayContaining([t.emailInvalid, t.passwordShort, t.usernameInvalid, t.displayNameRequired]));
    await act(async () => {
      field(renderer, "sign-up-username").props.onChangeText("ardi_k");
    });
    expect(texts(renderer)).not.toContain(t.usernameInvalid);
    expect(texts(renderer)).toEqual(expect.arrayContaining([t.emailInvalid, t.passwordShort, t.displayNameRequired]));
    await act(async () => {
      field(renderer, "sign-up-password").props.onChangeText("short");
    });
    expect(texts(renderer)).toContain(t.passwordShort);
    await act(async () => {
      field(renderer, "sign-up-password").props.onChangeText("a-long-enough-password");
    });
    expect(texts(renderer)).not.toContain(t.passwordShort);
  });

  it("does not carry the password typed on Sign in into the reset-password field", async () => {
    const renderer = await render("signIn");
    await act(async () => {
      field(renderer, "sign-in-password").props.onChangeText("typed-on-sign-in");
    });
    const forgot = renderer.root.findAll((node) => node.props.accessibilityRole === "button" && typeof node.props.onPress === "function" && node.findAll((child) => child.props.children === t.forgotLink).length > 0)[0];
    await act(async () => {
      forgot.props.onPress();
    });
    expect(field(renderer, "forgot-email")).toBeDefined();
    // Forgot > Reset: the new-password field starts empty.
    await act(async () => {
      field(renderer, "forgot-email").props.onChangeText("ardi@example.test");
    });
    const api = require("../../api") as typeof import("../../api");
    jest.spyOn(api, "requestPasswordReset").mockResolvedValue({ debugVerificationCode: undefined } as never);
    await act(async () => {
      press(renderer, "forgot-submit").props.onPress();
    });
    expect(field(renderer, "reset-password").props.value).toBe("");
  });

  it("goes back to Sign in on hardware back from Verify, and leaves the app only from Welcome", async () => {
    const renderer = await render("verify");
    expect(handlers.length).toBeGreaterThan(0);
    await act(async () => {
      expect(handlers[handlers.length - 1]()).toBe(true);
    });
    expect(texts(renderer)).toContain(t.signInTitle);
    const welcome = await render("welcome");
    expect(welcome).toBeDefined();
    expect(handlers[handlers.length - 1]()).toBe(false);
  });

  it("keeps the email address out of the sentence in every language, so no full stop wraps onto its own line", () => {
    for (const locale of ["sq", "mk", "en"] as const) {
      const body = getCopy(locale).auth.verifyBody;
      expect([locale, body.includes("{email}")]).toEqual([locale, false]);
      expect([locale, body.endsWith(":")]).toEqual([locale, true]);
    }
  });

  it("needs 8 characters for a password, and checks the age from the date of birth", () => {
    expect(PASSWORD_MIN).toBe(8);
    const now = new Date(2026, 11, 5);
    expect(isAtLeast18("2008-12-05", now)).toBe(true);
    expect(isAtLeast18("2008-12-06", now)).toBe(false);
    expect(isAtLeast18("1990-01-31", now)).toBe(true);
    expect(isAtLeast18("not a date", now)).toBe(false);
  });

  it("asks for the date of birth on sign-up with three lists that only offer valid dates", async () => {
    const renderer = await render("signUp");
    await act(async () => {
      press(renderer, "sign-up-submit").props.onPress();
    });
    expect(texts(renderer)).toContain(t.dobRequired);
    const choose = async (list: string, value: string) => {
      await act(async () => {
        press(renderer, `sign-up-dob-${list}`).props.onPress();
      });
      await act(async () => {
        press(renderer, `sign-up-dob-${list}-list-${value}`).props.onPress();
      });
    };
    await choose("month", "1"); // February (months count from 0)
    await act(async () => {
      press(renderer, "sign-up-dob-day").props.onPress();
    });
    // February offers 29 days at most; there is no 30th.
    expect(press(renderer, "sign-up-dob-day-list-28")).toBeDefined();
    expect(press(renderer, "sign-up-dob-day-list-29")).toBeDefined();
    expect(press(renderer, "sign-up-dob-day-list-30")).toBeUndefined();
    await act(async () => {
      press(renderer, "sign-up-dob-day-list-29").props.onPress();
    });
    // 29 February is only offered in leap years: 2000 yes, 2001 no, and nobody under 18.
    await act(async () => {
      press(renderer, "sign-up-dob-year").props.onPress();
    });
    expect(press(renderer, "sign-up-dob-year-list-2000")).toBeDefined();
    expect(press(renderer, "sign-up-dob-year-list-2001")).toBeUndefined();
    expect(press(renderer, `sign-up-dob-year-list-${new Date().getFullYear() - 1}`)).toBeUndefined();
    await act(async () => {
      press(renderer, "sign-up-dob-year-list-2000").props.onPress();
    });
    expect(texts(renderer)).not.toContain(t.dobRequired);
    expect(texts(renderer)).toEqual(expect.arrayContaining(["February", "29", "2000"]));
  });
});
