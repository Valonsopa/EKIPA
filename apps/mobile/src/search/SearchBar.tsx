import { useState } from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";
import { AppText, Icon, useFontsReady } from "../theme";
import { color, control, iconSize, radius, space, textColor, textStyle } from "../theme/tokens";

type Props = {
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  /** Spoken label of the text field. */
  label: string;
  hint?: string;
  clearLabel: string;
  filterLabel: string;
  /** Spoken label of the filter button when filters are on, e.g. "Filters, 2 active". */
  filterActiveLabel: (count: number) => string;
  onSubmitEditing?: () => void;
  onBlur?: () => void;
  testID?: string;
  /** How many filters (besides the text) are on. */
  activeCount: number;
  onOpenFilters: () => void;
  /** Opens the keyboard at once (Search opened from the Home search bar). */
  autoFocus?: boolean;
};

/**
 * The search bar: a magnifier, the text, a clear button, and the filter button at the end with a count badge.
 * The filters themselves live in a sheet (`FilterSheet`), so the screen stays calm.
 */
export function SearchBar({
  value,
  onChangeText,
  placeholder,
  label,
  hint,
  clearLabel,
  filterLabel,
  filterActiveLabel,
  onSubmitEditing,
  onBlur,
  testID = "search-query",
  activeCount,
  onOpenFilters,
  autoFocus,
}: Props) {
  const fontsReady = useFontsReady();
  const [focused, setFocused] = useState(false);
  const active = activeCount > 0;
  return (
    <View style={styles.row}>
      <View style={[styles.field, focused ? styles.fieldFocused : null]}>
        <Icon name="search" size={iconSize.button} color={textColor.textSecondary} />
        <TextInput
          testID={testID}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={color.textTertiary}
          selectionColor={color.focus}
          accessibilityLabel={label}
          accessibilityHint={hint}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
          autoFocus={autoFocus}
          maxLength={50}
          onFocus={() => setFocused(true)}
          onSubmitEditing={onSubmitEditing}
          onBlur={() => {
            setFocused(false);
            onBlur?.();
          }}
          style={[textStyle("bodyLarge", fontsReady), styles.input, { color: color.text }]}
        />
        {value.length > 0 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={clearLabel}
            onPress={() => onChangeText("")}
            hitSlop={8}
            style={styles.clear}
            testID={`${testID}-clear`}
          >
            <Icon name="close" size={iconSize.inline} color={textColor.textSecondary} />
          </Pressable>
        ) : null}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={active ? filterActiveLabel(activeCount) : filterLabel}
        onPress={onOpenFilters}
        style={({ pressed }) => [styles.filter, active ? styles.filterActive : null, pressed ? styles.filterPressed : null]}
        testID={`${testID}-filter-button`}
      >
        <Icon name="filter" size={iconSize.header} color={active ? color.onBrand : textColor.text} />
        {active ? (
          <View style={styles.badge} testID={`${testID}-filter-count`}>
            <AppText variant="caption" color="textInverse">
              {String(activeCount)}
            </AppText>
          </View>
        ) : null}
      </Pressable>
    </View>
  );
}

const SIZE = 52;

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: space[2] },
  field: {
    flex: 1,
    minHeight: SIZE,
    flexDirection: "row",
    alignItems: "center",
    gap: space[2],
    paddingLeft: space[4],
    paddingRight: space[2],
    borderRadius: radius.full,
    borderWidth: control.borderWidth,
    borderColor: color.borderStrong,
    backgroundColor: color.surface,
  },
  fieldFocused: { borderColor: color.focus },
  input: { flex: 1, paddingVertical: space[2] },
  clear: { width: 32, height: 32, borderRadius: radius.full, alignItems: "center", justifyContent: "center", backgroundColor: color.sunken },
  filter: {
    width: SIZE,
    height: SIZE,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: control.borderWidth,
    borderColor: color.borderStrong,
    backgroundColor: color.surface,
  },
  filterActive: { backgroundColor: color.brand[500], borderColor: color.brand[500] },
  filterPressed: { opacity: 0.8 },
  badge: {
    position: "absolute",
    top: -4,
    right: -4,
    minWidth: 20,
    height: 20,
    borderRadius: radius.full,
    paddingHorizontal: 5,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: color.text,
  },
});
