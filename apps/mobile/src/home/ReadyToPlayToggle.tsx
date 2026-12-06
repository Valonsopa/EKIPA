import { useCallback, useEffect, useState } from "react";
import { Animated, Pressable, StyleSheet, View } from "react-native";
import { getCopy } from "@ekipa/i18n";
import { ApiError, SessionExpiredError, fetchFriendsReady, fetchReadyToPlay, startReadyToPlay, stopReadyToPlay, type FriendReady, type ReadyToPlay } from "../api";
import { useApp } from "../app/AppContext";
import { formatTime } from "../lib/time";
import { AppText, ChipRow } from "../theme/ui";
import { useOpacityLoop } from "../theme/motion";
import { color, gradient, radius, space } from "../theme/tokens";

/** One breath (in and out) takes about 2.4 s; the glow is static with Reduce Motion (useOpacityLoop). */
export const READY_BREATH_MS = 2400;

/**
 * Home "Looking to Play / Ready to Play" toggle (T15). The server holds the state and ends it by itself; the toggle only
 * asks and shows the answer, so two devices never disagree for long. A failed change leaves the previous state.
 */
export function ReadyToPlayToggle() {
  const { locale, onSessionExpired } = useApp();
  const t = getCopy(locale).home.ready;
  const [state, setState] = useState<ReadyToPlay | null>(null);
  const [friends, setFriends] = useState<FriendReady[]>([]);
  const [minutes, setMinutes] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const glow = useOpacityLoop(0.35, READY_BREATH_MS, state?.active === true);

  const load = useCallback(async () => {
    try {
      const [ready, ready_friends] = await Promise.all([fetchReadyToPlay(), fetchFriendsReady().catch(() => [])]);
      setState(ready);
      setFriends(ready_friends);
    } catch {
      // The toggle stays hidden until the server answers; Home itself has its own error handling.
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (!state) return null;
  const chosen = minutes ?? state.defaultDurationMinutes;

  async function toggle() {
    if (!state || busy) return;
    setBusy(true);
    setError(null);
    try {
      setState(state.active ? await stopReadyToPlay() : await startReadyToPlay(chosen));
    } catch (reason) {
      if (reason instanceof SessionExpiredError) onSessionExpired();
      else setError(reason instanceof ApiError && reason.status === 422 ? t.noSport : t.failed);
    } finally {
      setBusy(false);
    }
  }

  const label = state.active ? t.on : t.off;
  const until = state.active && state.expiresAt ? t.until.replace("{time}", formatTime(locale, state.expiresAt)) : t.hint;
  return (
    <View style={styles.wrap} testID="ready-toggle">
      <Pressable
        onPress={() => void toggle()}
        disabled={busy}
        accessibilityRole="switch"
        accessibilityLabel={label}
        accessibilityHint={until}
        accessibilityState={{ checked: state.active, busy }}
        style={[styles.pill, state.active ? styles.pillOn : styles.pillOff]}
        testID="ready-toggle-switch"
      >
        {state.active ? <Animated.View pointerEvents="none" style={[styles.glow, { opacity: glow }]} testID="ready-toggle-glow" /> : null}
        <View style={[styles.dot, state.active ? styles.dotOn : styles.dotOff]} />
        <View style={styles.texts}>
          <AppText variant="label" color={state.active ? "text" : "textSecondary"}>
            {label}
          </AppText>
          <AppText variant="caption" color="textSecondary">
            {until}
          </AppText>
        </View>
      </Pressable>
      {!state.active ? (
        <ChipRow
          options={state.allowedDurationMinutes.map((m) => ({ value: String(m), label: t.hours.replace("{n}", String(m / 60)) }))}
          selected={String(chosen)}
          onToggle={(v) => setMinutes(Number(v))}
          accessibilityLabel={t.durationLabel}
          locale={locale}
          testID="ready-duration"
        />
      ) : null}
      {error ? (
        <AppText variant="caption" color="error" accessibilityLiveRegion="polite">
          {error}
        </AppText>
      ) : null}
      {friends.length > 0 ? (
        <AppText variant="caption" color="textSecondary" testID="ready-friends">
          {t.friendsReady}: {friends.map((f) => f.displayName).join(", ")}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space[2] },
  pill: { flexDirection: "row", alignItems: "center", gap: space[3], paddingVertical: space[3], paddingHorizontal: space[4], borderRadius: radius.md, borderWidth: 1, overflow: "hidden", minHeight: 56 },
  pillOff: { borderColor: color.borderStrong, backgroundColor: color.surface },
  pillOn: { borderColor: gradient.glow, backgroundColor: color.surface },
  glow: { ...StyleSheet.absoluteFill, backgroundColor: gradient.glow, opacity: 0.18 },
  dot: { width: 12, height: 12, borderRadius: 6 },
  dotOn: { backgroundColor: gradient.glow },
  dotOff: { backgroundColor: color.borderStrong },
  texts: { flex: 1, gap: 2 },
});
