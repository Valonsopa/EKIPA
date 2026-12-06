import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { getCopy } from "@ekipa/i18n";
import { SessionExpiredError, fetchXpLeaderboard, type XpBoard } from "../api";
import { useApp } from "../app/AppContext";
import { useBack } from "../app/navigation";
import { AppText, Banner, ChipRow, EmptyState, ListRow, RowGroup, Screen } from "../theme/ui";
import { space } from "../theme/tokens";

const SCOPES = ["global", "country", "city", "friends"] as const;
const WINDOWS = ["week", "month", "all"] as const;

/** Participation XP board (T17). Every row opens that player's profile; the server already hid what you may not see. */
export function LeaderboardScreen() {
  const { locale, push, onSessionExpired } = useApp();
  const copy = getCopy(locale);
  const t = copy.profileUi.xp;
  const [scope, setScope] = useState<(typeof SCOPES)[number]>("global");
  const [window, setWindow] = useState<(typeof WINDOWS)[number]>("all");
  const [board, setBoard] = useState<XpBoard | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    setError(null);
    fetchXpLeaderboard(scope, window)
      .then((value) => live && setBoard(value))
      .catch((reason) => {
        if (!live) return;
        if (reason instanceof SessionExpiredError) onSessionExpired();
        else setError(t.failed);
      });
    return () => {
      live = false;
    };
  }, [scope, window, onSessionExpired, t.failed]);

  const podium = board?.podium ? board.entries.slice(0, 3) : [];
  return (
    <Screen header={{ title: copy.nav.leaderboard, back: useBack() }} bottom="safeArea" testID="leaderboard">
      <View style={styles.stack}>
        {error ? <Banner tone="error" locale={locale} message={error} onDismiss={() => setError(null)} /> : null}
        <ChipRow
          options={SCOPES.map((v) => ({ value: v, label: t.scopes[v] }))}
          selected={scope}
          onToggle={setScope}
          accessibilityLabel={t.scopeLabel}
          locale={locale}
          testID="xp-scope"
        />
        <ChipRow
          options={WINDOWS.map((v) => ({ value: v, label: t.windows[v] }))}
          selected={window}
          onToggle={setWindow}
          accessibilityLabel={t.windowLabel}
          locale={locale}
          testID="xp-window"
        />
        {board?.me ? <AppText variant="label">{t.yourPosition.replace("{rank}", String(board.me.rank)).replace("{xp}", String(board.me.xp))}</AppText> : null}
        {podium.length > 0 ? (
          <View style={styles.podium} testID="xp-podium">
            {podium.map((entry) => (
              <View key={entry.userId} style={styles.podiumCell}>
                <AppText variant="headline">{entry.rank}</AppText>
                <AppText numberOfLines={1}>{entry.displayName}</AppText>
                <AppText variant="caption" color="textSecondary">{`${entry.xp} ${t.xpUnit}`}</AppText>
              </View>
            ))}
          </View>
        ) : null}
        {board && board.entries.length === 0 ? (
          <EmptyState title={t.empty} testID="xp-empty" />
        ) : board ? (
          <RowGroup>
            {board.entries.map((entry) => (
              <ListRow
                key={entry.userId}
                title={`${entry.rank}. ${entry.displayName}${entry.you ? ` (${t.you})` : ""}`}
                subtitle={`@${entry.username}`}
                meta={`${entry.xp} ${t.xpUnit}`}
                onPress={() => push({ name: "playerProfile", playerId: entry.userId })}
                testID={`xp-row-${entry.userId}`}
              />
            ))}
          </RowGroup>
        ) : null}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space[3] },
  podium: { flexDirection: "row", gap: space[2] },
  podiumCell: { flex: 1, alignItems: "center", gap: 2 },
});
