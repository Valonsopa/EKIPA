import { Pressable, StyleSheet, View } from "react-native";
import { color, radius, space, touch } from "../tokens";
import { AppText } from "./AppText";

export type SectionHeaderProps = {
  /** Stored in sentence case; shown uppercase ("Tonight in Prishtina"). */
  title: string;
  /** Optional link on the right ("All (12)"). */
  action?: { label: string; onPress: () => void };
  /** Tight variant for dense screens (Home on a small phone): a 28 pt row; the link keeps a 44 pt hit area. */
  compact?: boolean;
  testID?: string;
};

/** Section label (spec 3.2 `sectionLabel`) with an optional text link on the right. */
export function SectionHeader({ title, action, compact = false, testID }: SectionHeaderProps) {
  return (
    <View style={[styles.row, compact ? styles.rowCompact : null]} testID={testID}>
      <AppText variant="sectionLabel" color="textSecondary" accessibilityRole="header" style={styles.title}>
        {title}
      </AppText>
      {action ? (
        <Pressable
          accessibilityRole="link"
          onPress={action.onPress}
          hitSlop={compact ? { top: space[2], bottom: space[2], left: space[2], right: space[2] } : { top: space[1], bottom: space[1], left: space[2], right: space[2] }}
          style={({ pressed }) => [styles.link, compact ? styles.linkCompact : null, pressed ? styles.pressed : null]}
        >
          <AppText variant="label" color="textLink">
            {action.label}
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: touch.min,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space[3],
    paddingBottom: space[2],
  },
  rowCompact: { minHeight: space[6] + space[1], paddingBottom: 0 },
  title: { flex: 1 },
  link: { flexShrink: 1, maxWidth: "60%", minHeight: touch.min - space[2], minWidth: touch.min - space[4], justifyContent: "center", alignItems: "flex-end" },
  linkCompact: { minHeight: space[6] + space[1], minWidth: 0 },
  pressed: { backgroundColor: color.brand[50], borderRadius: radius.sm },
});
