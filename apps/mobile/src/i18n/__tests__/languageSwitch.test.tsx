import { act, create, type ReactTestInstance, type ReactTestRenderer } from "react-test-renderer";
import { Text } from "react-native";
import * as SecureStore from "expo-secure-store";
import { getCopy, type Locale } from "@ekipa/i18n";
import App from "../../../App";
import { BottomNavigation } from "../../theme/components";
import { SportThemeProvider } from "../../theme/sportTheme";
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
    (node) => node.props.accessibilityRole === "radio" && node.props.accessibilityLabel === label,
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
    expect(renderedText(renderer)).toEqual(expect.arrayContaining([sq.homeTitle, sq.signIn, sq.signUp]));

    for (const locale of ["mk", "en", "sq"] as Locale[]) {
      const copy = getCopy(locale);
      await act(async () => {
        languageButton(renderer, copy.languageNames[locale]).props.onPress();
      });
      const text = renderedText(renderer);
      expect(text).toEqual(
        expect.arrayContaining([copy.homeTitle, copy.signIn, copy.signUp, copy.activitiesTitle]),
      );
      for (const other of (["sq", "mk", "en"] as Locale[]).filter((item) => item !== locale)) {
        expect(text).not.toContain(getCopy(other).homeTitle);
      }
      expect(secureStore.setItemAsync).toHaveBeenLastCalledWith(LOCALE_STORAGE_KEY, locale);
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
    expect(renderedText(renderer)).toContain(getCopy("mk").homeTitle);
    await act(async () => {
      renderer.unmount();
    });
  });

  it("renders the bottom navigation in each language", async () => {
    let renderer: ReactTestRenderer | undefined;
    await act(async () => {
      renderer = create(
        <SportThemeProvider>
          <BottomNavigation active="home" locale="sq" onSelect={() => undefined} />
        </SportThemeProvider>,
      );
    });
    if (!renderer) throw new Error("Navigation did not render");
    const navigation = renderer;
    for (const locale of ["sq", "mk", "en"] as Locale[]) {
      await act(async () => {
        navigation.update(
          <SportThemeProvider>
            <BottomNavigation active="home" locale={locale} onSelect={() => undefined} />
          </SportThemeProvider>,
        );
      });
      const copy = getCopy(locale);
      expect(renderedText(navigation)).toEqual(
        expect.arrayContaining([copy.navHome, copy.navExplore, copy.navEvents, copy.navTeams, copy.navProfile]),
      );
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
