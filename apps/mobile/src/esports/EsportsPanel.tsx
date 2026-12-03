import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Linking as NativeLinking, Pressable, StyleSheet, Text, View } from "react-native";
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
import { AppCard } from "../theme/sportTheme";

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
    return new Date(value).toLocaleString(locale, {
      timeZone: "Europe/Skopje",
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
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
    <AppCard style={styles.card}>
      <Text style={styles.heading}>{copy.esportsTitle}</Text>
      {notice ? <Text accessibilityLiveRegion="polite" style={styles.notice}>{notice}</Text> : null}
      {error ? <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text> : null}

      {steam === null ? (
        <ActivityIndicator />
      ) : !steam.available ? (
        <Text style={styles.body}>{copy.steamUnavailable}</Text>
      ) : steam.linked && steam.steamId ? (
        <>
          <Text
            style={styles.link}
            accessibilityRole="link"
            onPress={() => (steam.profileUrl ? void NativeLinking.openURL(steam.profileUrl) : undefined)}
          >
            {copy.steamLinkedAs.replace("{steamId}", steam.steamId)}
          </Text>
          <PanelButton label={copy.steamUnlink} onPress={() => void unlink()} disabled={busy} />
        </>
      ) : (
        <>
          <Text style={styles.body}>{copy.steamNotLinked}</Text>
          <PanelButton label={copy.steamLink} onPress={() => void link()} disabled={busy} />
        </>
      )}

      <Text style={styles.subheading}>{copy.faceitTitle}</Text>
      {faceit === null ? null : faceit.status === "UNAVAILABLE" || faceit.stats === null ? (
        <Text style={styles.body}>{faceitUnavailableText(faceit)}</Text>
      ) : (
        <View>
          {faceit.status === "STALE" && faceit.fetchedAt ? (
            <Text style={styles.stale}>{copy.faceitStale.replace("{time}", time(faceit.fetchedAt))}</Text>
          ) : null}
          <StatRow label={copy.faceitNickname} value={shown(faceit.stats.nickname)} />
          <StatRow label={copy.faceitLevel} value={shown(faceit.stats.skillLevel)} />
          <StatRow label={copy.faceitElo} value={shown(faceit.stats.elo)} />
        </View>
      )}
    </AppCard>
  );
}

function StatRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.statRow}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={styles.statValue}>{value}</Text>
    </View>
  );
}

function PanelButton({ label, onPress, disabled }: { label: string; onPress: () => void; disabled: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.button, disabled && styles.buttonDisabled]}
    >
      <Text style={styles.buttonText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { gap: 8, marginTop: 16 },
  heading: { fontSize: 18, fontWeight: "700" },
  subheading: { fontSize: 15, fontWeight: "700", marginTop: 8 },
  body: { fontSize: 14, lineHeight: 20 },
  link: { fontSize: 14, textDecorationLine: "underline" },
  notice: { color: "#166534", fontSize: 14 },
  error: { color: "#b91c1c", fontSize: 14 },
  stale: { color: "#92400e", fontSize: 13 },
  statRow: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 2 },
  statLabel: { fontSize: 14 },
  statValue: { fontSize: 14, fontWeight: "700" },
  button: {
    alignSelf: "flex-start",
    backgroundColor: "#171a21",
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  buttonDisabled: { opacity: 0.5 },
  buttonText: { color: "#ffffff", fontWeight: "700" },
});
