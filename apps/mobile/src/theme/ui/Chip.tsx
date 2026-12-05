import { useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View, type LayoutChangeEvent, type ScrollViewInstance } from "react-native";
import { getCopy, type Locale } from "@ekipa/i18n";
import type { IconName } from "../icons";
import { useLargeText, useScreenPadding } from "../motion";
import { color, control, hitSlopFor, iconSize, layout, radius, space, textColor } from "../tokens";
import { AppText } from "./AppText";
import { Icon } from "./Icon";

export type FilterChipProps = {
  label: string;
  selected: boolean;
  onPress: () => void;
  /** `radio` inside a single-select group, `checkbox` for multi-select. Default `radio`. */
  role?: "radio" | "checkbox";
  /** Optional 16 pt leading icon (replaced by a check when selected). */
  icon?: IconName;
  accessibilityLabel?: string;
  testID?: string;
  onLayout?: (event: LayoutChangeEvent) => void;
};

/**
 * Filter chip (spec 6.4). 36 visual / 44 hit. Selected = ink fill, white label and a check icon, so the state
 * never relies on colour alone. Orange is reserved for the primary action.
 */
export function FilterChip({ label, selected, onPress, role = "radio", icon, accessibilityLabel, testID, onLayout }: FilterChipProps) {
  const iconName: IconName | undefined = selected ? "check" : icon;
  return (
    <Pressable
      testID={testID}
      onLayout={onLayout}
      accessibilityRole={role}
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={role === "checkbox" ? { checked: selected } : { selected, checked: selected }}
      onPress={onPress}
      hitSlop={hitSlopFor(control.chipHeight)}
      style={({ pressed }) => [
        styles.chip,
        selected
          ? { backgroundColor: pressed ? color.inkPressed : color.text, borderColor: color.text }
          : { backgroundColor: pressed ? color.sunken : color.surface, borderColor: color.borderStrong },
      ]}
    >
      {iconName ? (
        <Icon name={iconName} size={iconSize.inline} color={selected ? textColor.textInverse : textColor.text} />
      ) : null}
      <AppText variant="label" color={selected ? "textInverse" : "text"} style={styles.chipLabel}>
        {label}
      </AppText>
    </Pressable>
  );
}

export type ChipOption<V extends string> = { value: V; label: string; icon?: IconName; accessibilityLabel?: string };

export type ChipRowProps<V extends string> = {
  options: ReadonlyArray<ChipOption<V>>;
  /** One value for single-select, an array for multi-select. */
  /** One value (radio), an array (checkboxes), or null for a single choice with nothing chosen yet. */
  selected: V | ReadonlyArray<V> | null;
  onToggle: (value: V) => void;
  /** Spoken name of the group. */
  accessibilityLabel: string;
  locale: Locale;
  /**
   * "auto" (default): wrap for 6 options or fewer, horizontal scroll for more. At font scale ≥ 1.5 every row
   * wraps. Use "wrap"/"scroll" only when you know the longest locale's labels.
   */
  mode?: "auto" | "wrap" | "scroll";
  testID?: string;
};

const FADE_STEPS = [0.15, 0.35, 0.6, 0.85];

/**
 * A row of filter chips (spec 6.4). Scroll mode bleeds to the physical screen edge (negative margin equal to
 * the screen padding) and fades out at the right edge, so a cut-off chip reads as "more to the right". The
 * selected chip is scrolled into view on mount.
 */
export function ChipRow<V extends string>({
  options,
  selected,
  onToggle,
  accessibilityLabel,
  locale,
  mode = "auto",
  testID,
}: ChipRowProps<V>) {
  const largeText = useLargeText();
  const padding = useScreenPadding();
  const scrollRef = useRef<ScrollViewInstance>(null);
  const scrolledToSelected = useRef(false);
  const [atEnd, setAtEnd] = useState(false);
  const multiple = Array.isArray(selected);
  const isSelected = (value: V) => (multiple ? (selected as ReadonlyArray<V>).includes(value) : selected === value);
  const scroll = !largeText && (mode === "scroll" || (mode === "auto" && options.length > 6));
  const role = multiple ? "checkbox" : "radio";

  const chips = options.map((option) => (
    <FilterChip
      key={option.value}
      label={option.label}
      icon={option.icon}
      role={role}
      accessibilityLabel={option.accessibilityLabel}
      selected={isSelected(option.value)}
      onPress={() => onToggle(option.value)}
      testID={testID ? `${testID}-${option.value}` : undefined}
      onLayout={
        scroll && isSelected(option.value)
          ? (event) => {
              if (scrolledToSelected.current) return;
              scrolledToSelected.current = true;
              const x = Math.max(0, event.nativeEvent.layout.x - padding);
              scrollRef.current?.scrollTo({ x, animated: false });
            }
          : undefined
      }
    />
  ));

  if (!scroll) {
    return (
      <View
        testID={testID}
        accessibilityRole={multiple ? undefined : "radiogroup"}
        accessibilityLabel={accessibilityLabel}
        style={styles.wrap}
      >
        {chips}
      </View>
    );
  }

  return (
    <View style={{ marginHorizontal: -padding }} testID={testID}>
      <ScrollView
        ref={scrollRef}
        horizontal
        showsHorizontalScrollIndicator={false}
        accessibilityRole={multiple ? undefined : "radiogroup"}
        accessibilityLabel={accessibilityLabel}
        accessibilityHint={getCopy(locale).ui.chipRowHint}
        contentContainerStyle={[styles.scrollContent, { paddingHorizontal: padding }]}
        scrollEventThrottle={64}
        onScroll={(event) => {
          const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
          setAtEnd(contentOffset.x + layoutMeasurement.width >= contentSize.width - 1);
        }}
      >
        {chips}
      </ScrollView>
      {atEnd ? null : (
        <View pointerEvents="none" style={styles.fade} testID={testID ? `${testID}-fade` : undefined}>
          {FADE_STEPS.map((opacity) => (
            <View key={opacity} style={[styles.fadeStep, { opacity }]} />
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    maxWidth: "100%",
    minHeight: control.chipHeight,
    flexDirection: "row",
    alignItems: "center",
    gap: space[1],
    borderRadius: radius.sm,
    borderWidth: control.borderWidth,
    paddingHorizontal: space[3],
  },
  chipLabel: { flexShrink: 1 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: space[2], paddingVertical: space[1] },
  scrollContent: { flexDirection: "row", gap: space[2], paddingVertical: space[1] },
  fade: {
    position: "absolute",
    top: 0,
    bottom: 0,
    right: 0,
    width: layout.chipFadeWidth,
    flexDirection: "row",
  },
  fadeStep: { flex: 1, backgroundColor: color.bg },
});
