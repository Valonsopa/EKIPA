import { useCallback, useEffect, useState } from "react";
import { Linking as NativeLinking, StyleSheet, View } from "react-native";
import * as ExpoLinking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import { getCopy, type Locale } from "@ekipa/i18n";
import {
  ApiError,
  getFaceitStats,
  getSteamLink,
  SessionExpiredError,
  startSteamLink,
  unlinkSteam,
  type FaceitStatsState,
  type SteamLinkStatus,
} from "../api";
import { errorMessage } from "../i18n/errorMessages";
import { formatDateTime } from "../lib/time";
import { AppText, Button, InlineMessage, LoadingState, SectionHeader, color, fill, layout, space } from "../theme";

/** Result of the browser auth session: the app address the server sent the browser back to, if any. */
export type AuthSessionResult = { type: "success"; url: string } | { type: "cancel" | "dismiss" | "locked" };
export type OpenAuthSession = (authUrl: string, returnUrl: string) => Promise<AuthSessionResult>;

type Props = {
  locale: Locale;
  onSessionExpired: () => void;
  /** Opens Steam's sign-in page; replaceable in tests. */
  openAuthSession?: OpenAuthSession;
  /** App address Steam's sign-in returns to (ekipa://steam-link, or exp://.../--/steam-link in Expo Go). */
  returnUrl?: string;
};

async function openWithWebBrowser(authUrl: string, returnUrl: string): Promise<AuthSessionResult> {
  const result = await WebBrowser.openAuthSessionAsync(authUrl, returnUrl);
  return result.type === "success" ? { type: "success", url: result.url } : { type: "cancel" };
}

/** Reads status=linked|cancelled|error&code=... from the address the server redirected the browser to. */
export function parseSteamReturn(url: string): { status: string | null; code: string | null } {
  const query = url.includes("?") ? url.slice(url.indexOf("?") + 1).split("#")[0] : "";
  const values = new Map<string, string>();
  for (const pair of query.split("&")) {
    if (!pair) continue;
    const [name, value = ""] = pair.split("=");
    values.set(decodeURIComponent(name), decodeURIComponent(value));
  }
  return { status: values.get("status") ?? null, code: values.get("code") ?? null };
}

/** Steam link (official OpenID sign-in, AC-21) and FACEIT CS2 stats that are never invented (AC-22). */
export function EsportsPanel({ locale, onSessionExpired, openAuthSession = openWithWebBrowser, returnUrl }: Props) {
  const copy = getCopy(locale);
  const [steam, setSteam] = useState<SteamLinkStatus | null>(null);
  const [faceit, setFaceit] = useState<FaceitStatsState | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const [steamStatus, faceitState] = await Promise.all([getSteamLink(), getFaceitStats()]);
      setSteam(steamStatus);
      setFaceit(faceitState);
    } catch (caught) {
      if (caught instanceof SessionExpiredError) return onSessionExpired();
      setError(errorMessage(caught, copy, copy.steamError));
    }
  }, [copy, onSessionExpired]);

  useEffect(() => {
    void load();
  }, [load]);

  async function link() {
    setBusy(true);
    setNotice("");
    setError("");
    try {
      const target = returnUrl ?? ExpoLinking.createURL("steam-link");
      const started = await startSteamLink(target);
      const result = await openAuthSession(started.authUrl, target);
      if (result.type !== "success") {
        setNotice(copy.steamLinkCancelled);
      } else {
        const { status, code } = parseSteamReturn(result.url);
        if (status === "linked") setNotice(copy.steamLinked);
        else if (status === "cancelled") setNotice(copy.steamLinkCancelled);
        else setError(errorMessage(new ApiError(code ?? "", 400, code ?? undefined), copy, copy.steamError));
      }
      await load();
    } catch (caught) {
      if (caught instanceof SessionExpiredError) onSessionExpired();
      else setError(errorMessage(caught, copy, copy.steamError));
    } finally {
      setBusy(false);
    }
  }

  async function unlink() {
    setBusy(true);
    setNotice("");
    setError("");
    try {
      await unlinkSteam();
      setNotice(copy.steamUnlinked);
      await load();
    } catch (caught) {
      if (caught instanceof SessionExpiredError) onSessionExpired();
      else setError(errorMessage(caught, copy, copy.steamError));
    } finally {
      setBusy(false);
    }
  }

  function time(value: string) {
    return formatDateTime(locale, value);
  }

  function faceitUnavailableText(state: FaceitStatsState): string {
    switch (state.reason) {
      case "NOT_CONFIGURED":
        return copy.faceitNotConfigured;
      case "STEAM_NOT_LINKED":
        return copy.faceitSteamNotLinked;
      case "NO_DATA":
        return copy.faceitNoData;
      default:
        return copy.faceitProviderError;
    }
  }

  function shown(value: string | number | null) {
    return value === null ? copy.faceitValueMissing : String(value);
  }

  return (
    <View style={styles.card}>
      {notice ? <InlineMessage tone="success" message={notice} /> : null}
      {error ? <InlineMessage tone="error" message={error} /> : null}

      <SectionHeader title={copy.esportsUi.steamTitle} />
      {steam === null ? (
        <LoadingState locale={locale} rows={1} />
      ) : !steam.available ? (
        <AppText color="textSecondary">{copy.steamUnavailable}</AppText>
      ) : steam.linked && steam.steamId ? (
        <>
          <AppText
            color="textLink"
            accessibilityRole="link"
            onPress={() => (steam.profileUrl ? void NativeLinking.openURL(steam.profileUrl) : undefined)}
          >
            {fill(copy.steamLinkedAs, { steamId: steam.steamId })}
          </AppText>
          <Button variant="secondary" fullWidth={false} label={copy.steamUnlink} onPress={() => void unlink()} loading={busy} />
        </>
      ) : (
        <>
          <AppText>{copy.steamNotLinked}</AppText>
          <Button fullWidth={false} label={copy.steamLink} onPress={() => void link()} loading={busy} />
        </>
      )}

      <SectionHeader title={copy.faceitTitle} />
      {faceit === null ? null : faceit.status === "UNAVAILABLE" || faceit.stats === null ? (
        <AppText color="textSecondary">{faceitUnavailableText(faceit)}</AppText>
      ) : (
        <View>
          {faceit.status === "STALE" && faceit.fetchedAt ? (
            <InlineMessage tone="warning" message={fill(copy.faceitStale, { time: time(faceit.fetchedAt) })} />
          ) : null}
          <StatRow label={copy.faceitNickname} value={shown(faceit.stats.nickname)} />
          <StatRow label={copy.faceitLevel} value={shown(faceit.stats.skillLevel)} />
          <StatRow label={copy.faceitElo} value={shown(faceit.stats.elo)} />
        </View>
      )}
    </View>
  );
}

function StatRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.statRow}>
      <AppText color="textSecondary">{label}</AppText>
      <AppText variant="bodyStrong">{value}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: space[3] },
  statRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    minHeight: layout.rowMinHeightSingle,
    alignItems: "center",
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: color.divider,
  },
});
