import { act, create, type ReactTestInstance, type ReactTestRenderer } from "react-test-renderer";
import { Text } from "react-native";
import * as SecureStore from "expo-secure-store";
import { getCopy, type Locale } from "@ekipa/i18n";
import App from "../../../App";
import { fetchActivities } from "../../api";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { TabBar, mainTabs } from "../../theme";
import { getDeviceLocale, localeFromTag, LOCALE_STORAGE_KEY } from "../locale";

jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));

const secureStore = SecureStore as jest.Mocked<typeof SecureStore>;

function renderedText(renderer: ReactTestRenderer): string[] {
  return renderer.root
    .findAllByType(Text)
    .map((node) => flattenChildren(node))
    .filter((text) => text.length > 0);
}

function flattenChildren(node: ReactTestInstance): string {
  return node.children
    .map((child) => (typeof child === "string" ? child : flattenChildren(child)))
    .join("");
}

function languageButton(renderer: ReactTestRenderer, label: string): ReactTestInstance {
  const matches = renderer.root.findAll(
    (node) => node.props.accessibilityRole === "tab" && node.props.accessibilityLabel === label,
  );
  const pressable = matches.find((node) => typeof node.props.onPress === "function");
  if (!pressable) throw new Error(`No language button labelled ${label}`);
  return pressable;
}

async function renderApp(): Promise<ReactTestRenderer> {
  let renderer: ReactTestRenderer | undefined;
  await act(async () => {
    renderer = create(<App />);
  });
  if (!renderer) throw new Error("App did not render");
  return renderer;
}

describe("language switching", () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    jest.clearAllMocks();
    secureStore.getItemAsync.mockResolvedValue(null);
    const emptyCatalog = {
      ok: true,
      status: 200,
      headers: { get: () => "application/json" },
      json: async () => [],
    };
    global.fetch = jest.fn(async () => emptyCatalog as unknown as Response) as typeof fetch;
  });

  afterAll(() => {
    global.fetch = originalFetch;
  });

  it("changes the rendered welcome screen text and saves the choice", async () => {
    secureStore.getItemAsync.mockImplementation(async (key: string) =>
      key === LOCALE_STORAGE_KEY ? "sq" : null,
    );
    const renderer = await renderApp();
    const sq = getCopy("sq");
    expect(renderedText(renderer)).toEqual(expect.arrayContaining([sq.auth.welcomeHook, sq.auth.createAccount, sq.auth.signIn]));

    for (const locale of ["mk", "en", "sq"] as Locale[]) {
      const copy = getCopy(locale);
      await act(async () => {
        languageButton(renderer, copy.nav.languageEndonyms[locale]).props.onPress();
      });
      const text = renderedText(renderer);
      expect(text).toEqual(
        expect.arrayContaining([copy.auth.welcomeHook, copy.auth.createAccount, copy.auth.signIn]),
      );
      for (const other of (["sq", "mk", "en"] as Locale[]).filter((item) => item !== locale)) {
        expect(text).not.toContain(getCopy(other).auth.welcomeHook);
      }
      expect(secureStore.setItemAsync).toHaveBeenLastCalledWith(LOCALE_STORAGE_KEY, locale);
      // The API is asked in the same language as the screen.
      await fetchActivities(locale);
      const [, init] = (global.fetch as jest.Mock).mock.calls.slice(-1)[0] as [string, RequestInit];
      expect((init.headers as Record<string, string>)["Accept-Language"]).toBe(locale);
    }

    await act(async () => {
      renderer.unmount();
    });
  });

  it("starts in the language saved on the device", async () => {
    secureStore.getItemAsync.mockImplementation(async (key: string) =>
      key === LOCALE_STORAGE_KEY ? "mk" : null,
    );
    const renderer = await renderApp();
    expect(renderedText(renderer)).toContain(getCopy("mk").auth.welcomeHook);
    await act(async () => {
      renderer.unmount();
    });
  });

  it("renders the tab bar in each language", async () => {
    const tabBar = (locale: Locale) => (
      <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } }}>
        <TabBar tabs={mainTabs(locale)} activeKey="home" onSelect={() => undefined} />
      </SafeAreaProvider>
    );
    let renderer: ReactTestRenderer | undefined;
    await act(async () => {
      renderer = create(tabBar("sq"));
    });
    if (!renderer) throw new Error("Tab bar did not render");
    const navigation = renderer;
    for (const locale of ["sq", "mk", "en"] as Locale[]) {
      await act(async () => {
        navigation.update(tabBar(locale));
      });
      const ui = getCopy(locale).ui;
      expect(renderedText(navigation)).toEqual(expect.arrayContaining([ui.tabHome, ui.tabMatches, ui.tabTeams, ui.tabSearch, ui.tabProfile]));
    }
  });

  it("defaults to the device language when supported, otherwise English", () => {
    expect(localeFromTag("sq-AL")).toBe("sq");
    expect(localeFromTag("mk-MK")).toBe("mk");
    expect(localeFromTag("en-US")).toBe("en");
    expect(localeFromTag("de-DE")).toBe("en");
    expect(localeFromTag("sr_RS")).toBe("en");
    expect(localeFromTag(undefined)).toBe("en");
    expect(["sq", "mk", "en"]).toContain(getDeviceLocale());
  });
});
