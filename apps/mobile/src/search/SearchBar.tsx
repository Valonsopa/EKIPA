import { useState } from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";
import { getCopy, type Locale } from "@ekipa/i18n";
import { AppText, fill, Icon, useFontsReady } from "../theme";
import { color, control, iconSize, radius, space, textColor, textStyle } from "../theme/tokens";

type Props = {
  locale: Locale;
  value: string;
  onChangeText: (value: string) => void;
  /** How many filters (besides the text) are on. */
  activeCount: number;
  onOpenFilters: () => void;
};

/**
 * The search bar: a magnifier, the text, a clear button, and the filter button at the end with a count badge.
 * The filters themselves live in a sheet (`FilterSheet`), so the screen stays calm.
 */
export function SearchBar({ locale, value, onChangeText, activeCount, onOpenFilters }: Props) {
  const t = getCopy(locale).search;
  const fontsReady = useFontsReady();
  const [focused, setFocused] = useState(false);
  const active = activeCount > 0;
  return (
    <View style={styles.row}>
      <View style={[styles.field, focused ? styles.fieldFocused : null]}>
        <Icon name="search" size={iconSize.button} color={textColor.textSecondary} />
        <TextInput
          testID="search-query"
          value={value}
          onChangeText={onChangeText}
          placeholder={t.queryPlaceholder}
          placeholderTextColor={color.textTertiary}
          selectionColor={color.focus}
          accessibilityLabel={t.queryLabel}
          accessibilityHint={t.queryHelper}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
          maxLength={50}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          style={[textStyle("bodyLarge", fontsReady), styles.input, { color: color.text }]}
        />
        {value.length > 0 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t.queryClear}
            onPress={() => onChangeText("")}
            hitSlop={8}
            style={styles.clear}
            testID="search-clear"
          >
            <Icon name="close" size={iconSize.inline} color={textColor.textSecondary} />
          </Pressable>
        ) : null}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={active ? fill(t.filtersOpenCount, { n: activeCount }) : t.filtersOpen}
        onPress={onOpenFilters}
        style={({ pressed }) => [styles.filter, active ? styles.filterActive : null, pressed ? styles.filterPressed : null]}
        testID="search-filter-button"
      >
        <Icon name="filter" size={iconSize.header} color={active ? color.onBrand : textColor.text} />
        {active ? (
          <View style={styles.badge} testID="search-filter-count">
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
