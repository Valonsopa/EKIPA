import { StyleSheet, View } from "react-native";
import { getCopy, type Locale } from "@ekipa/i18n";
import { fill, spotsText, type SpotsStatus } from "../format";
import { color, control, radiusDetail, space, type TextColorName } from "../tokens";
import { AppText } from "./AppText";

export type SpotsLeftProps = {
  taken: number;
  capacity: number;
  /** People on the waitlist; shown as a second line when the match is full. */
  waitlist?: number;
  locale: Locale;
  /** Right-aligned in a row's right column (default); left in the stacked layout. */
  align?: "right" | "left";
  testID?: string;
};

const STATUS_TEXT: Record<SpotsStatus, TextColorName> = { open: "open", almostFull: "almostFull", full: "full" };
const STATUS_DOT: Record<SpotsStatus, string> = {
  open: color.status.open.dot,
  almostFull: color.status.almostFull.dot,
  full: color.status.full.dot,
};

/**
 * Spots-left indicator (spec 6.8): always text ("3 spots" / "Full"), plus a line-up slot bar (one square per
 * player up to 14, a proportional bar above). The bar is hidden from screen readers; the text says
 * "3 free spots of 10".
 */
export function SpotsLeft({ taken, capacity, waitlist, locale, align = "right", testID }: SpotsLeftProps) {
  const spots = spotsText(locale, taken, capacity);
  const filled = Math.min(taken, capacity);
  const alignItems = align === "right" ? "flex-end" : "flex-start";
  return (
    <View
      style={[styles.container, { alignItems }]}
      accessible
      accessibilityLabel={spots.accessibilityLabel}
      testID={testID}
    >
      <AppText variant="labelStrong" color={STATUS_TEXT[spots.status]}>
        {spots.label}
      </AppText>
      {spots.status === "full" && waitlist !== undefined && waitlist > 0 ? (
        <AppText variant="caption" color="textSecondary">
          {fill(getCopy(locale).ui.spotsWaitlist, { n: waitlist })}
        </AppText>
      ) : null}
      {capacity > 0 && capacity <= control.slotBarMaxCapacity ? (
        <View style={[styles.slots, { justifyContent: alignItems }]} accessible={false} importantForAccessibility="no-hide-descendants">
          {Array.from({ length: capacity }, (_, index) => (
            <View
              key={index}
              style={[
                styles.slot,
                index < filled
                  ? { backgroundColor: color.text, borderColor: color.text }
                  : { borderColor: STATUS_DOT[spots.status] },
              ]}
            />
          ))}
        </View>
      ) : capacity > control.slotBarMaxCapacity ? (
        <View style={styles.longBar} accessible={false} importantForAccessibility="no-hide-descendants">
          <View style={[styles.longBarFill, { width: `${(filled / capacity) * 100}%` }]} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: space[1] },
  slots: { flexDirection: "row", gap: control.slotGap },
  slot: {
    width: control.slotSize,
    height: control.slotSize,
    borderRadius: radiusDetail.slot,
    borderWidth: control.borderWidth,
  },
  longBar: {
    width: control.longBarWidth,
    height: control.longBarHeight,
    backgroundColor: color.neutral300,
    overflow: "hidden",
  },
  longBarFill: { height: control.longBarHeight, backgroundColor: color.text },
});
