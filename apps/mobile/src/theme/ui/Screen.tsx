import { useEffect, useRef, useState, type ReactElement, type ReactNode } from "react";
import {
  Animated,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type RefreshControlProps,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { IconName } from "../icons";
import { useReducedMotion, useScreenPadding } from "../motion";
import { color, control, iconSize, layout, motion, radius, space, textColor } from "../tokens";
import { AppText } from "./AppText";
import { Icon } from "./Icon";
import { LiveBackdrop } from "./LiveBackdrop";

export type HeaderAction =
  | { kind: "icon"; icon: IconName; accessibilityLabel: string; onPress: () => void }
  | { kind: "text"; label: string; onPress: () => void; accessibilityLabel?: string };

export type ScreenHeaderProps = {
  title: string;
  /**
   * Sub-screens only: a 44 × 44 chevron that goes to the real parent. `accessibilityLabel` names the parent
   * ("Back to Teams"). Tab-root screens have no back button.
   */
  back?: { onPress: () => void; accessibilityLabel: string };
  /** Makes the title a 44 pt button with a chevron-down (Home city switcher). */
  onTitlePress?: { onPress: () => void; accessibilityLabel: string };
  /**
   * One action on the right: an icon button or a text button ("Create"). Never a floating bottom-right
   * control (dev-menu zone), never sign out.
   */
  rightAction?: HeaderAction;
  /** Bottom divider rule; `Screen` turns it on after the content scrolls more than 4 pt. */
  showDivider?: boolean;
  testID?: string;
};

/**
 * Screen header (spec 6.1). Opaque `bg`, paddingTop = insets.top, 52 pt content row. It never scrolls, so
 * nothing is drawn under the status bar, notch or Dynamic Island except this opaque background.
 */
export function ScreenHeader({ title, back, onTitlePress, rightAction, showDivider = false, testID }: ScreenHeaderProps) {
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const rule = useRef(new Animated.Value(showDivider ? 1 : 0)).current;
  useEffect(() => {
    const toValue = showDivider ? 1 : 0;
    if (reduced) {
      rule.setValue(toValue);
      return;
    }
    Animated.timing(rule, {
      toValue,
      duration: motion.duration.headerRule,
      easing: motion.easing.linear,
      useNativeDriver: true,
    }).start();
  }, [reduced, rule, showDivider]);

  const variant = back ? "headline" : "title";
  const titleText = (
    <AppText variant={variant} numberOfLines={2} accessibilityRole="header" style={styles.titleText}>
      {title}
    </AppText>
  );
  return (
    <View style={[styles.header, { paddingTop: insets.top }]} testID={testID}>
      <View style={[styles.row, back ? styles.rowWithBack : null]}>
        {back ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={back.accessibilityLabel}
            onPress={back.onPress}
            style={({ pressed }) => [styles.iconButton, pressed ? styles.pressed : null]}
            testID={testID ? `${testID}-back` : undefined}
          >
            <Icon name="back" size={iconSize.header} color={textColor.text} />
          </Pressable>
        ) : null}
        <View style={styles.title}>
          {onTitlePress ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={onTitlePress.accessibilityLabel}
              onPress={onTitlePress.onPress}
              style={({ pressed }) => [styles.titleButton, pressed ? styles.pressed : null]}
            >
              <AppText variant="headline" numberOfLines={2} style={styles.titleText}>
                {title}
              </AppText>
              <Icon name="dropdown" size={iconSize.header} color={textColor.text} />
            </Pressable>
          ) : (
            titleText
          )}
        </View>
        {rightAction ? <HeaderActionButton action={rightAction} testID={testID ? `${testID}-action` : undefined} /> : null}
      </View>
      <Animated.View style={[styles.rule, { opacity: rule }]} />
    </View>
  );
}

function HeaderActionButton({ action, testID }: { action: HeaderAction; testID?: string }) {
  if (action.kind === "icon") {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={action.accessibilityLabel}
        onPress={action.onPress}
        style={({ pressed }) => [styles.iconButton, pressed ? styles.pressed : null]}
        testID={testID}
      >
        <Icon name={action.icon} size={iconSize.header} color={textColor.text} />
      </Pressable>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={action.accessibilityLabel ?? action.label}
      onPress={action.onPress}
      style={({ pressed }) => [styles.textButton, pressed ? styles.textPressed : null]}
      testID={testID}
    >
      <AppText variant="button" color="textLink">
        {action.label}
      </AppText>
    </Pressable>
  );
}

export type ScreenProps = {
  /** Rendered as a fixed `ScreenHeader` outside the scroll view. Omit for a headerless screen (the status-bar band stays opaque). */
  header?: ScreenHeaderProps;
  children: ReactNode;
  /** Default true. `false` for screens that manage their own list (FlatList) inside `children`. */
  scroll?: boolean;
  /**
   * What sits below the content: "tabBar" (the tab bar handles the inset; content ends 24 pt above it),
   * "safeArea" (sub-screens without a tab bar). Default "tabBar".
   */
  bottom?: "tabBar" | "safeArea";
  /** A sticky bottom action (create flows longer than one screen). Gets insets.bottom + 12 below it. */
  footer?: ReactNode;
  /** Forms: avoid the keyboard so the focused field and its error stay visible. */
  keyboardAvoiding?: boolean;
  refreshControl?: ReactElement<RefreshControlProps>;
  /** Replaces nothing: drawn over the live backdrop and under the content (a full-screen picture). */
  backdrop?: ReactNode;
  /** The welcome screen only: the green backdrop slowly changes. Every other screen is static dark green. */
  breathing?: boolean;
  /** Layout-only overrides for the content container. */
  contentStyle?: StyleProp<ViewStyle>;
  testID?: string;
};

/**
 * The frame of every screen (spec 4.3): paper background, dark status-bar content, fixed header outside the
 * ScrollView, screen padding, bottom padding above the tab bar or the bottom inset, optional keyboard
 * avoidance and a sticky footer.
 */
export function Screen({
  header,
  children,
  scroll = true,
  bottom = "tabBar",
  footer,
  keyboardAvoiding = false,
  refreshControl,
  contentStyle,
  backdrop,
  breathing = false,
  testID,
}: ScreenProps) {
  const insets = useSafeAreaInsets();
  const padding = useScreenPadding();
  const [scrolled, setScrolled] = useState(false);
  const bottomInset = bottom === "safeArea" && !footer ? insets.bottom : 0;
  const contentPadding: ViewStyle = {
    paddingHorizontal: padding,
    paddingTop: space[4],
    paddingBottom: space[6] + bottomInset,
  };

  function onScroll(event: NativeSyntheticEvent<NativeScrollEvent>) {
    const next = event.nativeEvent.contentOffset.y > 4;
    if (next !== scrolled) setScrolled(next);
  }

  const body = scroll ? (
    <ScrollView
      style={styles.flex}
      contentContainerStyle={[contentPadding, contentStyle]}
      keyboardShouldPersistTaps="handled"
      onScroll={onScroll}
      scrollEventThrottle={64}
      refreshControl={refreshControl}
      testID={testID ? `${testID}-scroll` : undefined}
    >
      {children}
    </ScrollView>
  ) : (
    <View style={[styles.flex, contentStyle]}>{children}</View>
  );

  const main = (
    <>
      {header ? (
        <ScreenHeader {...header} showDivider={header.showDivider ?? scrolled} />
      ) : (
        <View style={[styles.statusBand, { height: insets.top }]} />
      )}
      {body}
      {footer ? (
        <View
          style={[
            styles.footer,
            {
              paddingHorizontal: padding,
              paddingBottom: (bottom === "safeArea" ? insets.bottom : 0) + layout.stickyActionBottomGap,
            },
          ]}
        >
          {footer}
        </View>
      ) : null}
    </>
  );

  return (
    <View style={styles.screen} testID={testID}>
      <LiveBackdrop breathing={breathing} />
      {backdrop}
      <StatusBar style="light" />
      {keyboardAvoiding ? (
        <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : undefined}>
          {main}
        </KeyboardAvoidingView>
      ) : (
        main
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.bg },
  flex: { flex: 1 },
  statusBand: { backgroundColor: color.transparent },
  header: { backgroundColor: color.transparent, zIndex: 1 },
  row: {
    minHeight: layout.headerHeight,
    flexDirection: "row",
    alignItems: "center",
    gap: space[1],
    paddingHorizontal: space[4],
  },
  rowWithBack: { paddingLeft: space[1] },
  title: { flex: 1, minWidth: 0 },
  titleText: { flexShrink: 1 },
  titleButton: {
    minHeight: control.iconButton,
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: space[1],
    borderRadius: radius.sm,
  },
  iconButton: {
    width: control.iconButton,
    height: control.iconButton,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.sm,
  },
  textButton: {
    minHeight: control.iconButton,
    minWidth: control.iconButton,
    justifyContent: "center",
    paddingHorizontal: space[2],
    borderRadius: radius.sm,
  },
  pressed: { backgroundColor: color.glassStrong },
  textPressed: { backgroundColor: color.brand[50] },
  rule: { height: StyleSheet.hairlineWidth, backgroundColor: color.divider },
  footer: { backgroundColor: "transparent", paddingTop: space[3] },
});
