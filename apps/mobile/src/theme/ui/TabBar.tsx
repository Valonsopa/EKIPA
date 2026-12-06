import { Animated, Pressable, StyleSheet, View } from "react-native";
import { BlurView } from "expo-blur";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getCopy, type Locale } from "@ekipa/i18n";
import type { IconName } from "../icons";
import { usePressScale } from "../motion";
import { color, control, elevation, gradient, iconSize, layout, motion, radius, textColor, touch } from "../tokens";
import { AppText } from "./AppText";
import { Icon } from "./Icon";

export type TabItem<K extends string> = {
  key: K;
  /** Short name that matches the destination; never wraps. */
  label: string;
  icon: IconName;
  /** Filled variant shown when selected. */
  iconSelected: IconName;
};

export type TabBarProps<K extends string> = {
  tabs: ReadonlyArray<TabItem<K>>;
  activeKey: K;
  onSelect: (key: K) => void;
  testID?: string;
};

export type MainTab = "home" | "matches" | "teams" | "chats" | "profile";

/** The five main tabs with the spec 6.11 names and icons, in order. */
export function mainTabs(locale: Locale): ReadonlyArray<TabItem<MainTab>> {
  const ui = getCopy(locale).ui;
  return [
    { key: "home", label: ui.tabHome, icon: "home", iconSelected: "homeSelected" },
    { key: "matches", label: ui.tabMatches, icon: "matches", iconSelected: "matchesSelected" },
    { key: "teams", label: ui.tabTeams, icon: "teams", iconSelected: "teamsSelected" },
    { key: "chats", label: ui.tabChats, icon: "chats", iconSelected: "chatsSelected" },
    { key: "profile", label: ui.tabProfile, icon: "profile", iconSelected: "profileSelected" },
  ];
}

/**
 * Tab bar (spec 6.11): `surface`, divider top rule, 56 + max(insets.bottom, 8). Selected = filled ink icon,
 * text600 ink label and a 3 × 24 brand bar at the top edge (a kit stripe). No tinted pill.
 */
export function TabBar<K extends string>({ tabs, activeKey, onSelect, testID }: TabBarProps<K>) {
  const insets = useSafeAreaInsets();
  return (
    <View
      accessibilityRole="tablist"
      testID={testID}
      style={[styles.bar, { paddingBottom: Math.max(insets.bottom, layout.tabBarMinBottomPadding) }]}
    >
      <BlurView pointerEvents="none" intensity={45} tint="dark" style={StyleSheet.absoluteFill} />
      {tabs.map((tab) => (
        <TabButton key={tab.key} tab={tab} selected={tab.key === activeKey} onPress={() => onSelect(tab.key)} />
      ))}
    </View>
  );
}

function TabButton<K extends string>({ tab, selected, onPress }: { tab: TabItem<K>; selected: boolean; onPress: () => void }) {
  const { scale, onPressIn, onPressOut } = usePressScale(motion.tabPressScale);
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityLabel={tab.label}
      accessibilityState={{ selected }}
      onPress={onPress}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      style={styles.tab}
    >
      {selected ? (
        <LinearGradient
          pointerEvents="none"
          colors={[...gradient.brand]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={[styles.indicator, styles.indicatorOn]}
        />
      ) : null}
      <Animated.View style={{ transform: [{ scale }] }}>
        <Icon
          name={selected ? tab.iconSelected : tab.icon}
          size={iconSize.header}
          color={selected ? textColor.text : textColor.textTertiary}
        />
      </Animated.View>
      <AppText variant={selected ? "tabSelected" : "tab"} color={selected ? "text" : "textTertiary"} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={styles.tabLabel}>
        {tab.label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: "row",
    backgroundColor: "rgba(10,10,18,0.55)",
    borderTopColor: color.glassBorder,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  tab: {
    flex: 1,
    minWidth: touch.min,
    height: layout.tabBarHeight,
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
  },
  // Long sq/mk names ("Kryefaqja", "Натпревари") shrink up to 20% to stay on one line; the full name is the accessibility label.
  tabLabel: { alignSelf: "stretch", textAlign: "center", paddingHorizontal: 2 },
  indicator: {
    position: "absolute",
    top: 0,
    width: control.tabIndicatorWidth,
    height: control.tabIndicatorHeight,
  },
  indicatorOn: { ...elevation.glow, borderRadius: radius.full },
});
