import { Pressable, StyleSheet, View } from "react-native";
import { color, control, hitSlopFor, radius, space } from "../tokens";
import { AppText } from "./AppText";

export type Segment<V extends string> = { value: V; label: string };

export type SegmentedControlProps<V extends string> = {
  /** 2–4 mutually exclusive views of the same data ("Today · Tomorrow · This week"). Not for filters. */
  segments: ReadonlyArray<Segment<V>>;
  value: V;
  onChange: (value: V) => void;
  accessibilityLabel: string;
  testID?: string;
};

/**
 * Segmented control (spec 6.5). If a label does not fit on one line at the current font scale, use a
 * `ChipRow` instead.
 */
export function SegmentedControl<V extends string>({ segments, value, onChange, accessibilityLabel, testID }: SegmentedControlProps<V>) {
  return (
    <View accessibilityRole="tablist" accessibilityLabel={accessibilityLabel} style={styles.track} testID={testID}>
      {segments.map((segment) => {
        const selected = segment.value === value;
        return (
          <Pressable
            key={segment.value}
            testID={testID ? `${testID}-${segment.value}` : undefined}
            accessibilityRole="tab"
            accessibilityLabel={segment.label}
            accessibilityState={{ selected }}
            onPress={() => onChange(segment.value)}
            hitSlop={{ top: hitSlopFor(control.segmentedHeight), bottom: hitSlopFor(control.segmentedHeight) }}
            style={({ pressed }) => [
              styles.segment,
              selected ? styles.selected : pressed ? styles.pressed : null,
            ]}
          >
            <AppText
              variant={selected ? "labelStrong" : "label"}
              color={selected ? "text" : "textSecondary"}
              numberOfLines={1}
              align="center"
            >
              {segment.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    minHeight: control.segmentedHeight,
    flexDirection: "row",
    backgroundColor: color.sunken,
    borderColor: color.borderStrong,
    borderWidth: control.borderWidth,
    borderRadius: radius.sm,
    padding: 2,
  },
  segment: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.sm,
    borderWidth: control.borderWidth,
    borderColor: color.transparent,
    paddingHorizontal: space[2],
  },
  selected: { backgroundColor: color.surface, borderColor: color.text },
  pressed: { backgroundColor: color.divider },
});
