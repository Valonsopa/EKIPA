import { Modal, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useReducedMotion } from "../motion";
import { color, elevation, iconSize, layout, radius, space, textColor } from "../tokens";
import { AppText } from "./AppText";
import { Button } from "./Button";
import { Icon } from "./Icon";

export type PickerOption<V extends string> = { value: V; label: string; detail?: string };

export type PickerDialogProps<V extends string> = {
  visible: boolean;
  title: string;
  body?: string;
  options: ReadonlyArray<PickerOption<V>>;
  selected?: V | null;
  onSelect: (value: V) => void;
  onClose: () => void;
  closeLabel: string;
  testID?: string;
};

/** A single-choice list in a dialog (city switcher and other short pickers). Rows are 56 pt with a check. */
export function PickerDialog<V extends string>({
  visible,
  title,
  body,
  options,
  selected,
  onSelect,
  onClose,
  closeLabel,
  testID,
}: PickerDialogProps<V>) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const dialogWidth = Math.min(width - layout.dialogMargin * 2, layout.dialogMaxWidth);
  return (
    <Modal visible={visible} transparent animationType={reduced ? "none" : "fade"} onRequestClose={onClose} statusBarTranslucent testID={testID}>
      <View style={styles.center}>
        <Pressable style={[StyleSheet.absoluteFill, styles.scrim]} onPress={onClose} accessible={false} importantForAccessibility="no" />
        <View
          style={[styles.dialog, { width: dialogWidth, maxHeight: height - insets.top - insets.bottom - space[8] }]}
          accessibilityViewIsModal
        >
          <AppText variant="headline" accessibilityRole="header">
            {title}
          </AppText>
          {body ? <AppText color="textSecondary">{body}</AppText> : null}
          <ScrollView style={styles.list}>
            {options.map((option) => {
              const isSelected = option.value === selected;
              return (
                <Pressable
                  key={option.value}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: isSelected }}
                  accessibilityLabel={option.detail ? `${option.label}, ${option.detail}` : option.label}
                  onPress={() => onSelect(option.value)}
                  style={({ pressed }) => [styles.row, pressed ? styles.pressed : null]}
                  testID={testID ? `${testID}-${option.value}` : undefined}
                >
                  <View style={styles.rowText}>
                    <AppText variant="rowTitle">{option.label}</AppText>
                    {option.detail ? (
                      <AppText variant="caption" color="textSecondary">
                        {option.detail}
                      </AppText>
                    ) : null}
                  </View>
                  {isSelected ? <Icon name="check" size={iconSize.button} color={textColor.text} /> : null}
                </Pressable>
              );
            })}
          </ScrollView>
          <Button variant="secondary" label={closeLabel} onPress={onClose} testID={testID ? `${testID}-close` : undefined} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  scrim: { backgroundColor: color.scrim },
  dialog: { backgroundColor: color.surface, borderRadius: radius.md, padding: space[5], gap: space[3], ...elevation[2] },
  list: { flexGrow: 0 },
  row: {
    minHeight: layout.rowMinHeightSingle,
    flexDirection: "row",
    alignItems: "center",
    gap: space[3],
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: color.divider,
  },
  rowText: { flex: 1, gap: space[1] },
  pressed: { backgroundColor: color.sunken },
});
