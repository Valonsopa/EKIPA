import { Pressable, ScrollView, StyleSheet } from "react-native";
import { AppText, Icon, color, iconSize, radius, space, textColor } from "../theme";

export type AppliedChip = { key: string; label: string; removeLabel: string; onRemove: () => void };

/** The filters that are on, as small chips under the search bar; one tap removes one. */
export function AppliedChips({ chips, testID }: { chips: ReadonlyArray<AppliedChip>; testID: string }) {
  if (chips.length === 0) return null;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row} testID={testID}>
      {chips.map((chip) => (
        <Pressable
          key={chip.key}
          accessibilityRole="button"
          accessibilityLabel={chip.removeLabel}
          onPress={chip.onRemove}
          style={({ pressed }) => [styles.chip, pressed ? styles.pressed : null]}
          testID={`${testID}-${chip.key}`}
        >
          <AppText variant="label" color="text">
            {chip.label}
          </AppText>
          <Icon name="close" size={iconSize.inline} color={textColor.textSecondary} />
        </Pressable>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { gap: space[2] },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[2],
    minHeight: 36,
    paddingHorizontal: space[3],
    borderRadius: radius.full,
    backgroundColor: color.brand[50],
    borderWidth: 1,
    borderColor: color.brand[500],
  },
  pressed: { opacity: 0.75 },
});
