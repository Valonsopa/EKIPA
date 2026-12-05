import { StyleSheet, View } from "react-native";
import { getCopy, type Locale } from "@ekipa/i18n";
import type { GroupStandings } from "../api";
import { AppText, Icon, color, control, iconSize, radius, space, textColor } from "../theme";

type Props = {
  locale: Locale;
  groups: GroupStandings[];
  /** Kept for callers; the tables use the shared tokens. */
  activitySlug?: string;
};

/** Group tables as the server computed them (order and tie-breakers come from the server). Pure. */
export function StandingsView({ locale, groups }: Props) {
  const copy = getCopy(locale);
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
      <AppText variant="sectionLabel">{copy.tournamentStandingsTitle}</AppText>
      {groups.map((group) => (
        <View key={group.label} style={styles.group} testID={`standings-group-${group.label}`}>
          <AppText variant="bodyStrong" style={styles.groupTitle}>
            {copy.tournamentGroup.replace("{label}", group.label)}
          </AppText>
          <View style={styles.row}>
            <AppText variant="caption" color="textSecondary" style={styles.position}>
              #
            </AppText>
            <AppText variant="caption" color="textSecondary" style={styles.team}>
              {copy.standingsTeam}
            </AppText>
            {columns.map((column) => (
              <AppText key={column} variant="caption" color="textSecondary" align="right" style={styles.number}>
                {column}
              </AppText>
            ))}
          </View>
          {group.rows.map((row) => (
            <View
              key={row.teamId}
              style={[styles.row, row.qualifies && styles.qualifies]}
              testID={`standings-row-${group.label}-${row.position}`}
              accessible
              accessibilityLabel={[
                `${row.position}. ${row.teamName}`,
                ...[row.played, row.won, row.drawn, row.lost, row.goalDifference, row.points].map(
                  (value, index) => `${columns[index]} ${value}`,
                ),
                row.qualifies ? copy.standingsQualifies : null,
              ]
                .filter(Boolean)
                .join(", ")}
            >
              <AppText variant="labelStrong" color="textSecondary" style={styles.position}>
                {String(row.position)}
              </AppText>
              <View style={styles.teamCell}>
                {row.qualifies ? <Icon name="check" size={iconSize.inline} color={textColor.success} /> : null}
                <AppText variant="bodyStrong" numberOfLines={2} style={styles.teamName}>
                  {row.teamName}
                </AppText>
              </View>
              {[row.played, row.won, row.drawn, row.lost, row.goalDifference, row.points].map((value, index) => (
                <AppText
                  key={columns[index]}
                  variant={index === columns.length - 1 ? "labelStrong" : "label"}
                  align="right"
                  style={styles.number}
                >
                  {index === 4 && value > 0 ? `+${value}` : String(value)}
                </AppText>
              ))}
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { gap: space[3] },
  group: {
    gap: space[1],
    borderWidth: control.borderWidth,
    borderColor: color.divider,
    borderRadius: radius.md,
    padding: space[3],
    backgroundColor: color.surface,
  },
  groupTitle: { marginBottom: space[1] },
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: space[1],
    borderLeftWidth: control.focusWidth,
    borderLeftColor: color.transparent,
    paddingLeft: space[1],
  },
  qualifies: { borderLeftColor: color.status.success.fg },
  position: { width: space[6] },
  team: { flex: 1 },
  teamCell: { flex: 1, flexDirection: "row", alignItems: "center", gap: space[1] },
  teamName: { flex: 1 },
  number: { minWidth: space[8] },
});
