import { Pressable, StyleSheet, View } from "react-native";
import { color, radius, space, touch } from "../tokens";
import { AppText } from "./AppText";

export type SectionHeaderProps = {
  /** Stored in sentence case; shown uppercase ("Tonight in Prishtina"). */
  title: string;
  /** Optional link on the right ("All (12)"). */
  action?: { label: string; onPress: () => void };
  testID?: string;
};

/** Section label (spec 3.2 `sectionLabel`) with an optional text link on the right. */
export function SectionHeader({ title, action, testID }: SectionHeaderProps) {
  return (
    <View style={styles.row} testID={testID}>
      <AppText variant="sectionLabel" color="textSecondary" accessibilityRole="header" style={styles.title}>
        {title}
      </AppText>
      {action ? (
        <Pressable
          accessibilityRole="link"
          onPress={action.onPress}
          hitSlop={space[3]}
          style={({ pressed }) => (pressed ? styles.pressed : null)}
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
    alignItems: "flex-end",
    justifyContent: "space-between",
    gap: space[3],
    paddingBottom: space[2],
  },
  title: { flex: 1 },
  pressed: { backgroundColor: color.brand[50], borderRadius: radius.sm },
});
