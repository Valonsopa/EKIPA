import { StyleSheet, Text, View } from "react-native";
import { getCopy, type Locale } from "@ekipa/i18n";
import type { GroupStandings } from "../api";
import { getSportTheme } from "../theme/sportTheme";

type Props = {
  locale: Locale;
  groups: GroupStandings[];
  activitySlug: string;
};

/** Group tables as the server computed them (order and tie-breakers come from the server). Pure. */
export function StandingsView({ locale, groups, activitySlug }: Props) {
  const copy = getCopy(locale);
  const accent = getSportTheme(activitySlug).accent;
  if (groups.length === 0) return null;
  const columns = [
    copy.standingsPlayed,
    copy.standingsWon,
    copy.standingsDrawn,
    copy.standingsLost,
    copy.standingsGoalDifference,
    copy.standingsPoints,
  ];
  return (
    <View style={styles.wrapper}>
      <Text style={styles.heading}>{copy.tournamentStandingsTitle}</Text>
      {groups.map((group) => (
        <View key={group.label} style={styles.group} testID={`standings-group-${group.label}`}>
          <Text style={[styles.groupTitle, { color: accent }]}>{copy.tournamentGroup.replace("{label}", group.label)}</Text>
          <View style={styles.row}>
            <Text style={[styles.cell, styles.position]}>#</Text>
            <Text style={[styles.cell, styles.team, styles.header]}>{copy.standingsTeam}</Text>
            {columns.map((column) => (
              <Text key={column} style={[styles.cell, styles.number, styles.header]}>
                {column}
              </Text>
            ))}
          </View>
          {group.rows.map((row) => (
            <View
              key={row.teamId}
              style={[styles.row, row.qualifies && { borderLeftColor: accent }]}
              testID={`standings-row-${group.label}-${row.position}`}
              accessibilityLabel={row.qualifies ? copy.standingsQualifies : undefined}
            >
              <Text style={[styles.cell, styles.position]}>{row.position}</Text>
              <Text style={[styles.cell, styles.team]} numberOfLines={1}>
                {row.teamName}
              </Text>
              {[row.played, row.won, row.drawn, row.lost, row.goalDifference, row.points].map((value, index) => (
                <Text
                  key={columns[index]}
                  style={[styles.cell, styles.number, index === columns.length - 1 && styles.points]}
                >
                  {index === 4 && value > 0 ? `+${value}` : value}
                </Text>
              ))}
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { gap: 10 },
  heading: { color: "#FFFFFF", fontSize: 15, fontWeight: "800" },
  group: { gap: 4, borderWidth: 1, borderColor: "#344153", borderRadius: 12, padding: 10, backgroundColor: "#111827" },
  groupTitle: { fontWeight: "800", marginBottom: 4 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 4,
    borderLeftWidth: 3,
    borderLeftColor: "transparent",
    paddingLeft: 4,
  },
  cell: { color: "#E5E7EB" },
  header: { color: "#9CA3AF", fontWeight: "700" },
  position: { width: 22, color: "#9CA3AF" },
  team: { flex: 1, fontWeight: "700" },
  number: { width: 32, textAlign: "right" },
  points: { fontWeight: "800" },
});
