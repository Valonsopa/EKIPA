import { StyleSheet, View } from "react-native";
import { getCopy, type Locale } from "@ekipa/i18n";
import { formatScore } from "../format";
import { color, layout, space } from "../tokens";
import { AppText } from "./AppText";
import { Crest } from "./rows";
import { StatusBadge } from "./StatusBadge";

export type ScoreboardTeam = { name: string; shortName?: string; sportSlug: string };

export type ScoreboardStatus =
  | { kind: "scheduled"; time: string }
  | { kind: "live"; detail?: string }
  | { kind: "finished" }
  | { kind: "disputed" };

export type ScoreboardProps = {
  locale: Locale;
  home: ScoreboardTeam;
  away: ScoreboardTeam;
  /** Omit before kickoff. */
  score?: { home: number; away: number } | null;
  status: ScoreboardStatus;
  /** Esports: map scores under the status ("Mirage 13–9 · Inferno 11–13"). */
  mapScores?: string;
  /** Fixture-list variant: a 56 pt row with names and the score on the right. */
  compact?: boolean;
  testID?: string;
};

/**
 * Score block (spec 6.10): home | score | away. A leading team is never highlighted by colour. Disputed
 * results carry a warning badge and are never shown as final.
 */
export function Scoreboard({ locale, home, away, score, status, mapScores, compact = false, testID }: ScoreboardProps) {
  const ui = getCopy(locale).ui;
  const scoreText = score ? formatScore(score.home, score.away) : null;
  const statusLabel =
    status.kind === "live"
      ? [ui.badgeLive, status.detail].filter(Boolean).join(" ")
      : status.kind === "finished"
        ? ui.badgeFinished
        : status.kind === "disputed"
          ? ui.badgeDisputed
          : status.time;
  const a11y = [home.name, scoreText ?? "", away.name, statusLabel].filter(Boolean).join(", ");

  if (compact) {
    return (
      <View style={styles.compact} accessible accessibilityLabel={a11y} testID={testID}>
        <View style={styles.compactNames}>
          <AppText variant="rowTitle" numberOfLines={1}>
            {home.name}
          </AppText>
          <AppText variant="rowTitle" numberOfLines={1}>
            {away.name}
          </AppText>
        </View>
        {status.kind === "live" ? <StatusBadge status="live" locale={locale} /> : null}
        {status.kind === "disputed" ? <StatusBadge status="disputed" locale={locale} /> : null}
        <AppText variant={scoreText ? "scoreCompact" : "time"}>{scoreText ?? (status.kind === "scheduled" ? status.time : "")}</AppText>
      </View>
    );
  }

  return (
    <View style={styles.block} accessible accessibilityLabel={a11y} testID={testID}>
      <TeamColumn team={home} />
      <View style={styles.center}>
        {scoreText ? <AppText variant="score">{scoreText}</AppText> : null}
        {status.kind === "scheduled" ? (
          <AppText variant="time">{status.time}</AppText>
        ) : status.kind === "live" ? (
          <View style={styles.liveLine}>
            <StatusBadge status="live" locale={locale} />
            {status.detail ? (
              <AppText variant="dayLabel" color="textSecondary">
                {status.detail}
              </AppText>
            ) : null}
          </View>
        ) : (
          <StatusBadge status={status.kind} locale={locale} />
        )}
        {mapScores ? (
          <AppText variant="caption" color="textSecondary" align="center">
            {mapScores}
          </AppText>
        ) : null}
      </View>
      <TeamColumn team={away} />
    </View>
  );
}

function TeamColumn({ team }: { team: ScoreboardTeam }) {
  return (
    <View style={styles.team}>
      <Crest name={team.name} sportSlug={team.sportSlug} />
      <AppText variant="teamShort" align="center" numberOfLines={2}>
        {team.shortName ?? team.name}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  block: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[3],
    backgroundColor: color.surface,
    padding: space[4],
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: color.divider,
  },
  team: { flex: 1, alignItems: "center", gap: space[2] },
  center: { alignItems: "center", gap: space[1] },
  liveLine: { flexDirection: "row", alignItems: "center", gap: space[2] },
  compact: {
    minHeight: layout.rowMinHeightSingle,
    flexDirection: "row",
    alignItems: "center",
    gap: space[3],
    backgroundColor: color.surface,
    paddingHorizontal: space[4],
    paddingVertical: space[2],
  },
  compactNames: { flex: 1 },
});
