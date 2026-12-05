import { Animated, StyleSheet, View } from "react-native";
import { getCopy, type Locale } from "@ekipa/i18n";
import type { IconName } from "../icons";
import { useOpacityLoop } from "../motion";
import { color, control, iconSize, motion, radius, space, textColor, type TextColorName } from "../tokens";
import { AppText } from "./AppText";
import { Icon } from "./Icon";

export type BadgeStatus =
  | "open"
  | "almostFull"
  | "full"
  | "live"
  | "confirmed"
  | "verified"
  | "pending"
  | "cancelled"
  | "finished"
  | "disputed";

type BadgeLook = { background: string; text: TextColorName; icon?: IconName; liveDot?: boolean };

const LOOKS: Record<BadgeStatus, BadgeLook> = {
  open: { background: color.status.open.tint, text: "open" },
  almostFull: { background: color.status.almostFull.tint, text: "almostFull" },
  full: { background: color.status.full.tint, text: "full" },
  live: { background: color.status.live.fill, text: "textInverse", liveDot: true },
  confirmed: { background: color.status.confirmed.fill, text: "textInverse", icon: "check" },
  verified: { background: color.status.confirmed.fill, text: "textInverse", icon: "verified" },
  pending: { background: color.status.warning.tint, text: "warning" },
  cancelled: { background: color.status.cancelled.tint, text: "textTertiary" },
  finished: { background: color.sunken, text: "textSecondary" },
  disputed: { background: color.status.warning.tint, text: "warning", icon: "error" },
};

const LABEL_KEYS = {
  open: "badgeOpen",
  almostFull: "badgeAlmostFull",
  full: "badgeFull",
  live: "badgeLive",
  confirmed: "badgeConfirmed",
  verified: "badgeVerified",
  pending: "badgePending",
  cancelled: "badgeCancelled",
  finished: "badgeFinished",
  disputed: "badgeDisputed",
} as const satisfies Record<BadgeStatus, string>;

export type StatusBadgeProps = {
  status: BadgeStatus;
  locale: Locale;
  /** Override the standard word (for example a role or "BO3"); the colour still comes from `status`. */
  label?: string;
  testID?: string;
};

/**
 * Status badge (spec 6.7). Always a word, never colour alone. Live is a solid red block with a pulsing white
 * dot (static with reduced motion).
 */
export function StatusBadge({ status, locale, label, testID }: StatusBadgeProps) {
  const look = LOOKS[status];
  const text = label ?? getCopy(locale).ui[LABEL_KEYS[status]];
  return (
    <View style={[styles.badge, { backgroundColor: look.background }]} testID={testID} accessibilityRole="text">
      {look.liveDot ? <LiveDot /> : null}
      {look.icon ? <Icon name={look.icon} size={iconSize.badge} color={textColor[look.text]} /> : null}
      <AppText variant="badge" color={look.text} style={styles.label}>
        {text}
      </AppText>
    </View>
  );
}

function LiveDot() {
  const opacity = useOpacityLoop(motion.liveDotMinOpacity, motion.duration.liveDotLoop);
  return <Animated.View style={[styles.dot, { opacity }]} />;
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: "flex-start",
    // A long word ("JE BRENDA", "ВНАТРЕ СИ") must never be cut to a stub: the badge keeps a readable minimum
    // width and lets the label wrap onto a second line instead of clipping it.
    maxWidth: "100%",
    minWidth: control.badgeHeight * 2,
    minHeight: control.badgeHeight,
    paddingVertical: 2,
    flexDirection: "row",
    alignItems: "center",
    gap: space[1],
    borderRadius: radius.sm,
    paddingHorizontal: 6,
  },
  label: { flexShrink: 1 },
  dot: { width: 6, height: 6, borderRadius: radius.full, backgroundColor: color.status.live.on },
});
