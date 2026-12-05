import { useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Pressable,
  StyleSheet,
  View,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import type { IconName } from "../icons";
import { usePressScale } from "../motion";
import { color, control, elevation, gradient, hitSlopFor, iconSize, radius, space, textColor, touch, type TextColorName } from "../tokens";
import { AppText } from "./AppText";
import { Icon } from "./Icon";

export type ButtonVariant = "primary" | "secondary" | "tertiary" | "destructive" | "destructiveSecondary";
export type ButtonSize = "md" | "sm";

export type ButtonProps = {
  label: string;
  onPress: () => void;
  /** Max one `primary` per screen. Default `primary`. */
  variant?: ButtonVariant;
  /** `md` 48 high (forms, dialogs); `sm` 40 visual / 44 hit (inside rows). Default `md`. */
  size?: ButtonSize;
  /** Optional 20 pt leading icon. */
  icon?: IconName;
  /** Colour of the primary button: the brand gradient (default) or green. */
  tone?: "brand" | "green";
  /**
   * Disable only when the action cannot happen for a reason outside the current form (spec 6.2). Always pass
   * `disabledReason` with it: it is shown under the button and read as the accessibility hint.
   */
  disabled?: boolean;
  disabledReason?: string;
  /** A link at the end of the reason line when the fix lives elsewhere ("Add sport"). */
  disabledReasonAction?: { label: string; onPress: () => void };
  /** In flight: spinner in place of the icon, `loadingLabel` (a progressive verb) in place of the label. */
  loading?: boolean;
  loadingLabel?: string;
  /** Full width in forms and dialogs (default); sized to content in rows. */
  fullWidth?: boolean;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  testID?: string;
  /** Layout only (margins, flex). */
  style?: StyleProp<ViewStyle>;
};

type VariantStyle = {
  fill: string;
  pressedFill: string;
  border: string | null;
  borderWidth: number;
  label: TextColorName;
  spinner: string;
  scales: boolean;
};

const VARIANTS: Record<ButtonVariant, VariantStyle> = {
  primary: {
    fill: gradient.brand[0],
    pressedFill: gradient.brandPressed[0],
    border: null,
    borderWidth: 0,
    label: "onBrand",
    spinner: color.onBrand,
    scales: true,
  },
  secondary: {
    fill: color.glass,
    pressedFill: color.glassStrong,
    border: color.glassBorder,
    borderWidth: control.outlineWidth,
    label: "text",
    spinner: color.text,
    scales: false,
  },
  tertiary: {
    fill: color.transparent,
    pressedFill: color.brand[50],
    border: null,
    borderWidth: 0,
    label: "textLink",
    spinner: color.textLink,
    scales: false,
  },
  destructive: {
    fill: color.status.error.fill,
    pressedFill: color.status.error.fillPressed,
    border: null,
    borderWidth: 0,
    label: "textInverse",
    spinner: color.status.error.on,
    scales: true,
  },
  destructiveSecondary: {
    fill: color.glass,
    pressedFill: color.status.error.tint,
    border: color.status.error.fg,
    borderWidth: control.outlineWidth,
    label: "error",
    spinner: color.status.error.fg,
    scales: false,
  },
};

/**
 * The one button (spec 6.2). Disabled looks different in shape, not opacity: sunken fill, dashed outline, a
 * lock icon and a visible reason line.
 */
export function Button({
  label,
  onPress,
  variant = "primary",
  size = "md",
  icon,
  tone = "brand",
  disabled = false,
  disabledReason,
  disabledReasonAction,
  loading = false,
  loadingLabel,
  fullWidth = true,
  accessibilityLabel,
  accessibilityHint,
  testID,
  style,
}: ButtonProps) {
  const v = VARIANTS[variant];
  const { scale, onPressIn, onPressOut } = usePressScale();
  const [restWidth, setRestWidth] = useState<number | null>(null);
  const [pressedNow, setPressedNow] = useState(false);
  const isDisabled = disabled && !loading;
  const blocked = disabled || loading;
  const height = size === "sm" ? control.buttonHeightSmall : control.buttonHeight;
  const tertiary = variant === "tertiary";

  function rememberWidth(event: LayoutChangeEvent) {
    if (!loading) setRestWidth(event.nativeEvent.layout.width);
  }

  const green = tone === "green" && variant === "primary";
  const labelColor: TextColorName = isDisabled ? "textTertiary" : green ? "textInverse" : v.label;
  const leading = loading ? (
    <ActivityIndicator size="small" color={v.spinner} testID={testID ? `${testID}-spinner` : undefined} />
  ) : isDisabled && !tertiary ? (
    <Icon name="locked" size={iconSize.button} color={textColor.textTertiary} />
  ) : icon ? (
    <Icon name={icon} size={iconSize.button} color={textColor[labelColor]} />
  ) : null;

  return (
    <View style={[fullWidth ? styles.full : styles.content, style]}>
      <Animated.View style={v.scales ? { transform: [{ scale }] } : null}>
        <Pressable
          testID={testID}
          accessibilityRole="button"
          accessibilityLabel={accessibilityLabel ?? label}
          accessibilityHint={isDisabled && disabledReason ? disabledReason : accessibilityHint}
          accessibilityState={{ disabled: blocked, busy: loading }}
          disabled={blocked}
          onPress={onPress}
          onLayout={rememberWidth}
          hitSlop={hitSlopFor(height)}
          onPressIn={() => {
            setPressedNow(true);
            if (v.scales) onPressIn();
          }}
          onPressOut={() => {
            setPressedNow(false);
            if (v.scales) onPressOut();
          }}
          style={({ pressed }) => [
            styles.base,
            { minHeight: Math.max(height, tertiary ? touch.min : height) },
            isDisabled && !tertiary
              ? styles.disabled
              : {
                  backgroundColor: pressed && !blocked ? v.pressedFill : v.fill,
                  borderColor: v.border ?? color.transparent,
                  borderWidth: v.borderWidth,
                },
            loading && restWidth !== null ? { minWidth: restWidth } : null,
            variant === "primary" && !isDisabled ? (green ? styles.glowGreen : styles.glow) : null,
          ]}
        >
          {variant === "primary" && !isDisabled ? (
            <LinearGradient
              pointerEvents="none"
              colors={[...(green ? (pressedNow ? gradient.greenPressed : gradient.green) : pressedNow ? gradient.brandPressed : gradient.brand)]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.gradientFill}
            />
          ) : null}
          {leading}
          <AppText variant="button" color={labelColor} align="center" style={styles.label}>
            {loading && loadingLabel ? loadingLabel : label}
          </AppText>
        </Pressable>
      </Animated.View>
      {isDisabled && disabledReason ? (
        <View style={styles.reason} testID={testID ? `${testID}-reason` : undefined}>
          <Icon name="info" size={iconSize.inline} color={textColor.textSecondary} />
          <AppText variant="caption" color="textSecondary" style={styles.reasonText}>
            {disabledReason}
          </AppText>
        </View>
      ) : null}
      {isDisabled && disabledReason && disabledReasonAction ? (
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={disabledReasonAction.label}
          onPress={disabledReasonAction.onPress}
          style={styles.reasonLink}
        >
          <AppText variant="caption" color="textLink" style={styles.reasonLinkText}>
            {disabledReasonAction.label}
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  full: { alignSelf: "stretch" },
  content: { alignSelf: "flex-start" },
  base: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: space[2],
    borderRadius: radius.sm,
    paddingHorizontal: space[4],
    paddingVertical: space[1],
  },
  gradientFill: { ...StyleSheet.absoluteFill as object, borderRadius: radius.sm },
  glow: { ...elevation.glow },
  glowGreen: { ...elevation.glow, shadowColor: gradient.greenGlow },
  disabled: {
    backgroundColor: color.sunken,
    borderColor: color.borderStrong,
    borderWidth: control.borderWidth,
    borderStyle: "dashed",
  },
  label: { flexShrink: 1 },
  reason: { flexDirection: "row", alignItems: "flex-start", gap: space[1], marginTop: space[2] },
  reasonText: { flex: 1 },
  /** A 44 pt target under the reason, aligned with the reason text (16 pt icon + 4 pt gap). */
  reasonLink: { minHeight: touch.min, justifyContent: "center", alignSelf: "flex-start", paddingLeft: iconSize.inline + space[1] },
  reasonLinkText: { textDecorationLine: "underline" },
});
