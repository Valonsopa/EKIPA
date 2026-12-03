import { act, create, type ReactTestInstance, type ReactTestRenderer } from "react-test-renderer";
import { Text } from "react-native";
import { getCopy } from "@ekipa/i18n";
import * as api from "../../api";
import type { FaceitStatsState, SteamLinkStatus } from "../../api";
import { EsportsPanel, parseSteamReturn, type OpenAuthSession } from "../EsportsPanel";

jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));

jest.mock("expo-web-browser", () => ({ openAuthSessionAsync: jest.fn() }));
jest.mock("expo-linking", () => ({ createURL: jest.fn((path: string) => `ekipa://${path}`) }));

jest.mock("../../api", () => ({
  ...jest.requireActual("../../api"),
  getSteamLink: jest.fn(),
  getFaceitStats: jest.fn(),
  startSteamLink: jest.fn(),
  unlinkSteam: jest.fn(),
}));

const getSteamLink = api.getSteamLink as jest.MockedFunction<typeof api.getSteamLink>;
const getFaceitStats = api.getFaceitStats as jest.MockedFunction<typeof api.getFaceitStats>;
const startSteamLink = api.startSteamLink as jest.MockedFunction<typeof api.startSteamLink>;
const unlinkSteam = api.unlinkSteam as jest.MockedFunction<typeof api.unlinkSteam>;
const copy = getCopy("en");

const notLinked: SteamLinkStatus = { available: true, linked: false, steamId: null, profileUrl: null, linkedAt: null };
const linked: SteamLinkStatus = {
  available: true,
  linked: true,
  steamId: "76561197960287930",
  profileUrl: "https://steamcommunity.com/profiles/76561197960287930",
  linkedAt: "2026-12-03T10:00:00Z",
};

function unavailable(reason: FaceitStatsState["reason"]): FaceitStatsState {
  return { status: "UNAVAILABLE", reason, stats: null, fetchedAt: null };
}

function flatten(node: ReactTestInstance): string {
  return node.children.map((child) => (typeof child === "string" ? child : flatten(child))).join("");
}

function texts(renderer: ReactTestRenderer): string[] {
  return renderer.root.findAllByType(Text).map(flatten);
}

function button(renderer: ReactTestRenderer, label: string): ReactTestInstance {
  const found = renderer.root.findAll(
    (node) =>
      node.props.accessibilityRole === "button" &&
      typeof node.props.onPress === "function" &&
      node.findAllByType(Text).some((text) => flatten(text) === label),
  );
  if (found.length === 0) throw new Error(`No button "${label}"`);
  return found[0];
}

async function render(props: Partial<Parameters<typeof EsportsPanel>[0]> = {}): Promise<ReactTestRenderer> {
  let renderer: ReactTestRenderer | undefined;
  await act(async () => {
    renderer = create(<EsportsPanel locale="en" onSessionExpired={jest.fn()} returnUrl="ekipa://steam-link" {...props} />);
  });
  return renderer as ReactTestRenderer;
}

beforeEach(() => {
  jest.clearAllMocks();
});

describe("EsportsPanel", () => {
  it("says plainly when Steam linking and FACEIT are not configured", async () => {
    getSteamLink.mockResolvedValue({ ...notLinked, available: false });
    getFaceitStats.mockResolvedValue(unavailable("NOT_CONFIGURED"));
    const renderer = await render();
    expect(texts(renderer)).toEqual(expect.arrayContaining([copy.steamUnavailable, copy.faceitNotConfigured]));
    expect(() => button(renderer, copy.steamLink)).toThrow();
  });

  it.each([
    ["STEAM_NOT_LINKED", copy.faceitSteamNotLinked],
    ["NO_DATA", copy.faceitNoData],
    ["PROVIDER_ERROR", copy.faceitProviderError],
  ] as const)("shows FACEIT %s as unavailable text and no numbers", async (reason, text) => {
    getSteamLink.mockResolvedValue(linked);
    getFaceitStats.mockResolvedValue(unavailable(reason));
    const renderer = await render();
    const shown = texts(renderer);
    expect(shown).toContain(text);
    expect(shown).not.toContain(copy.faceitElo);
    expect(shown).not.toContain(copy.faceitLevel);
  });

  it("shows real FACEIT values and a dash for a value FACEIT did not send", async () => {
    getSteamLink.mockResolvedValue(linked);
    getFaceitStats.mockResolvedValue({
      status: "AVAILABLE",
      reason: null,
      stats: { faceitPlayerId: "p-1", nickname: "besa", skillLevel: 7, elo: null },
      fetchedAt: "2026-12-03T10:00:00Z",
    });
    const shown = texts(await render());
    expect(shown).toEqual(expect.arrayContaining(["besa", "7", copy.faceitValueMissing]));
    expect(shown).toContain(copy.steamLinkedAs.replace("{steamId}", linked.steamId as string));
  });

  it("marks stale FACEIT values with the time they were fetched", async () => {
    getSteamLink.mockResolvedValue(linked);
    getFaceitStats.mockResolvedValue({
      status: "STALE",
      reason: "PROVIDER_ERROR",
      stats: { faceitPlayerId: "p-1", nickname: "besa", skillLevel: 7, elo: 1650 },
      fetchedAt: "2026-12-03T10:00:00Z",
    });
    const shown = texts(await render());
    expect(shown.some((text) => text.startsWith(copy.faceitStale.split("{time}")[0]))).toBe(true);
    expect(shown).toContain("1650");
  });

  it("links Steam through Steam's sign-in page and reports the result", async () => {
    getSteamLink.mockResolvedValueOnce(notLinked).mockResolvedValue(linked);
    getFaceitStats.mockResolvedValue(unavailable("NO_DATA"));
    startSteamLink.mockResolvedValue({
      authUrl: "https://steamcommunity.com/openid/login?openid.mode=checkid_setup",
      expiresAt: "2026-12-03T10:10:00Z",
    });
    const openAuthSession = jest.fn<ReturnType<OpenAuthSession>, Parameters<OpenAuthSession>>(async () => ({
      type: "success",
      url: "ekipa://steam-link?status=linked",
    }));
    const renderer = await render({ openAuthSession });

    await act(async () => {
      button(renderer, copy.steamLink).props.onPress();
    });

    expect(startSteamLink).toHaveBeenCalledWith("ekipa://steam-link");
    expect(openAuthSession).toHaveBeenCalledWith(
      "https://steamcommunity.com/openid/login?openid.mode=checkid_setup",
      "ekipa://steam-link",
    );
    expect(texts(renderer)).toEqual(expect.arrayContaining([copy.steamLinked, copy.steamUnlink]));
  });

  it("translates a rejected Steam response and a cancelled sign-in", async () => {
    getSteamLink.mockResolvedValue(notLinked);
    getFaceitStats.mockResolvedValue(unavailable("STEAM_NOT_LINKED"));
    startSteamLink.mockResolvedValue({ authUrl: "https://steamcommunity.com/openid/login", expiresAt: "" });
    const openAuthSession = jest
      .fn<ReturnType<OpenAuthSession>, Parameters<OpenAuthSession>>()
      .mockResolvedValueOnce({ type: "success", url: "ekipa://steam-link?status=error&code=STEAM_ACCOUNT_IN_USE" })
      .mockResolvedValueOnce({ type: "cancel" });
    const renderer = await render({ openAuthSession });

    await act(async () => {
      button(renderer, copy.steamLink).props.onPress();
    });
    expect(texts(renderer)).toContain(copy.errorSteamAccountInUse);

    await act(async () => {
      button(renderer, copy.steamLink).props.onPress();
    });
    expect(texts(renderer)).toContain(copy.steamLinkCancelled);
    expect(texts(renderer)).not.toContain(copy.errorSteamAccountInUse);
  });

  it("unlinks Steam", async () => {
    getSteamLink.mockResolvedValueOnce(linked).mockResolvedValue(notLinked);
    getFaceitStats.mockResolvedValue(unavailable("STEAM_NOT_LINKED"));
    unlinkSteam.mockResolvedValue(undefined);
    const renderer = await render();
    await act(async () => {
      button(renderer, copy.steamUnlink).props.onPress();
    });
    expect(unlinkSteam).toHaveBeenCalledTimes(1);
    expect(texts(renderer)).toEqual(expect.arrayContaining([copy.steamUnlinked, copy.steamLink]));
  });

  it("parses the app address the server sends the browser back to", () => {
    expect(parseSteamReturn("ekipa://steam-link?status=linked")).toEqual({ status: "linked", code: null });
    expect(parseSteamReturn("exp://192.168.1.2:8081/--/steam-link?status=error&code=STEAM_LINK_EXPIRED")).toEqual({
      status: "error",
      code: "STEAM_LINK_EXPIRED",
    });
    expect(parseSteamReturn("ekipa://steam-link")).toEqual({ status: null, code: null });
  });
});
