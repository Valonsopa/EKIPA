import { Pressable, StyleSheet, View } from "react-native";
import { getCopy, type Locale } from "@ekipa/i18n";
import { TONE_ICONS } from "../icons";
import { color, control, iconSize, radius, space, textColor, type Tone } from "../tokens";
import { AppText } from "./AppText";
import { Button } from "./Button";
import { Icon } from "./Icon";

const TONE_FG = {
  error: color.status.error.fg,
  warning: color.status.warning.fg,
  success: color.status.success.fg,
  info: color.status.info.fg,
} as const satisfies Record<Tone, string>;

const TONE_TINT = {
  error: color.status.error.tint,
  warning: color.status.warning.tint,
  success: color.status.success.tint,
  info: color.status.info.tint,
} as const satisfies Record<Tone, string>;

export type BannerProps = {
  tone: Tone;
  /** Optional bold first sentence. */
  title?: string;
  message: string;
  /** Optional tertiary action on its own line ("Try again", "Verify email"). */
  action?: { label: string; onPress: () => void };
  /** Shows a 44 × 44 close button. Omit for conditions that clear themselves (offline). */
  onDismiss?: () => void;
  locale: Locale;
  testID?: string;
};

/**
 * Inline banner (spec 6.12) at the top of the content for persistent conditions: tint background, 4 pt bar in
 * the status colour, status icon, body text in ink. One per screen, highest severity wins.
 */
export function Banner({ tone, title, message, action, onDismiss, locale, testID }: BannerProps) {
  return (
    <View
      style={[styles.banner, { backgroundColor: TONE_TINT[tone], borderLeftColor: TONE_FG[tone] }]}
      accessibilityRole={tone === "error" ? "alert" : undefined}
      accessibilityLiveRegion="polite"
      testID={testID}
    >
      <Icon name={TONE_ICONS[tone]} size={iconSize.button} color={TONE_FG[tone]} />
      <View style={styles.body}>
        {title ? <AppText variant="bodyStrong">{title}</AppText> : null}
        <AppText variant="body">{message}</AppText>
        {action ? <Button variant="tertiary" label={action.label} onPress={action.onPress} fullWidth={false} style={styles.action} /> : null}
      </View>
      {onDismiss ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={getCopy(locale).ui.dismiss}
          onPress={onDismiss}
          style={({ pressed }) => [styles.close, pressed ? styles.closePressed : null]}
        >
          <Icon name="close" size={iconSize.button} color={textColor.text} />
        </Pressable>
      ) : null}
    </View>
  );
}

export type InlineMessageProps = {
  tone: Tone;
  message: string;
  testID?: string;
};

/** A one-line status message next to the thing it is about (caption, status colour, 16 pt icon). */
export function InlineMessage({ tone, message, testID }: InlineMessageProps) {
  const textName = tone === "error" ? "error" : tone === "warning" ? "warning" : tone === "success" ? "success" : "info";
  return (
    <View
      style={styles.inline}
      accessibilityRole={tone === "error" ? "alert" : undefined}
      accessibilityLiveRegion="polite"
      testID={testID}
    >
      <Icon name={TONE_ICONS[tone]} size={iconSize.inline} color={TONE_FG[tone]} />
      <AppText variant="caption" color={textName} style={styles.inlineText}>
        {message}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: space[3],
    borderRadius: radius.sm,
    borderLeftWidth: control.bannerBarWidth,
    padding: space[3],
  },
  body: { flex: 1, gap: space[1] },
  action: { marginLeft: -space[4] },
  close: {
    width: control.iconButton,
    height: control.iconButton,
    marginTop: -space[3],
    marginRight: -space[3],
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.sm,
  },
  closePressed: { backgroundColor: color.sunken },
  inline: { flexDirection: "row", alignItems: "flex-start", gap: space[1] },
  inlineText: { flex: 1 },
});
