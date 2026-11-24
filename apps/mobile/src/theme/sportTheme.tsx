import { MaterialCommunityIcons } from "@expo/vector-icons";
import * as SecureStore from "expo-secure-store";
import {
  AccessibilityInfo,
  Animated,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { Activity } from "../api";

export type SportTheme = {
  id: string;
  accent: string;
  tint: string;
};

export const SPORT_THEMES: Record<string, SportTheme> = {
  all: { id: "all", accent: "#A78BFA", tint: "#211B39" },
  football: { id: "football", accent: "#4ADE80", tint: "#103C29" },
  basketball: { id: "basketball", accent: "#FB923C", tint: "#48271B" },
  volleyball: { id: "volleyball", accent: "#38BDF8", tint: "#12364B" },
  tennis: { id: "tennis", accent: "#D4ED65", tint: "#35401C" },
  running: { id: "running", accent: "#FB7185", tint: "#421D2D" },
  esports: { id: "esports", accent: "#A78BFA", tint: "#2D204C" },
  swimming: { id: "swimming", accent: "#2DD4BF", tint: "#103C40" },
  cycling: { id: "cycling", accent: "#FACC15", tint: "#40371A" },
};

const SPORT_ALIASES: Record<string, string> = {
  "counter-strike-2": "esports",
  "table-tennis": "tennis",
  padel: "tennis",
};
const ACTIVE_SPORT_KEY = "ekipa.browsing-sport.v1";
const SportThemeContext = createContext<{
  activeSportId: string;
  activeTheme: SportTheme;
  persistenceFailed: boolean;
  reducedMotion: boolean;
  setActiveSport: (sportId: string) => void;
} | null>(null);

export function getSportTheme(sportId: string | null | undefined): SportTheme {
  const resolvedId = SPORT_ALIASES[sportId ?? ""] ?? sportId ?? "all";
  return SPORT_THEMES[resolvedId] ?? SPORT_THEMES.all;
}

export function SportThemeProvider({ children }: { children: ReactNode }) {
  const [activeSportId, setActiveSportId] = useState("all");
  const [persistenceFailed, setPersistenceFailed] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const loaded = useRef(false);
  const changedBeforeLoad = useRef(false);
  const activeSportRef = useRef(activeSportId);
  activeSportRef.current = activeSportId;

  useEffect(() => {
    let active = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((enabled) => {
      if (active) setReducedMotion(enabled);
    }).catch(() => {
      if (active) setReducedMotion(false);
    });
    const subscription = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      setReducedMotion,
    );
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    let active = true;
    async function restorePreference() {
      try {
        const savedSport = await SecureStore.getItemAsync(ACTIVE_SPORT_KEY);
        if (!active) return;
        if (changedBeforeLoad.current) {
          await SecureStore.setItemAsync(ACTIVE_SPORT_KEY, activeSportRef.current);
        } else if (savedSport) {
          setActiveSportId(savedSport);
        }
        setPersistenceFailed(false);
      } catch {
        if (active) setPersistenceFailed(true);
      } finally {
        if (active) loaded.current = true;
      }
    }
    void restorePreference();
    return () => {
      active = false;
    };
  }, []);

  const setActiveSport = useCallback((sportId: string) => {
    const nextSportId = sportId || "all";
    changedBeforeLoad.current = true;
    activeSportRef.current = nextSportId;
    setActiveSportId(nextSportId);
    if (!loaded.current) return;
    void SecureStore.setItemAsync(ACTIVE_SPORT_KEY, nextSportId).then(() => {
      setPersistenceFailed(false);
    }).catch(() => {
      setPersistenceFailed(true);
    });
  }, []);

  const value = useMemo(() => ({
    activeSportId,
    activeTheme: getSportTheme(activeSportId),
    persistenceFailed,
    reducedMotion,
    setActiveSport,
  }), [activeSportId, persistenceFailed, reducedMotion, setActiveSport]);

  return <SportThemeContext.Provider value={value}>{children}</SportThemeContext.Provider>;
}

export function useSportTheme() {
  const context = useContext(SportThemeContext);
  if (!context) throw new Error("useSportTheme must be used within SportThemeProvider");
  return context;
}

const SPORT_ICONS: Record<string, React.ComponentProps<typeof MaterialCommunityIcons>["name"]> = {
  all: "trophy-outline",
  football: "soccer",
  basketball: "basketball",
  volleyball: "volleyball",
  tennis: "tennis-ball",
  "table-tennis": "table-tennis",
  padel: "tennis-ball",
  running: "run",
  esports: "gamepad-variant",
  swimming: "swim",
  cycling: "bicycle",
};

export function SportIcon({
  sportId,
  size = 20,
  color = "#FFFFFF",
}: {
  sportId: string;
  size?: number;
  color?: string;
}) {
  const id = SPORT_ALIASES[sportId] ?? sportId;
  return (
    <MaterialCommunityIcons
      name={SPORT_ICONS[id] ?? "trophy-outline"}
      size={size}
      color={color}
      accessible={false}
    />
  );
}

export function SportSelector({
  activities,
  selectedSportId,
  allLabel,
  onSelect,
}: {
  activities: Activity[];
  selectedSportId: string;
  allLabel: string;
  onSelect: (sportId: string) => void;
}) {
  const options = [{ slug: "all", name: allLabel }, ...activities];
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.selector}
      accessibilityRole="radiogroup"
    >
      {options.map((activity) => {
        const selected = selectedSportId === activity.slug;
        const theme = getSportTheme(activity.slug);
        const color = selected ? "#080D16" : "#D1D5DB";
        return (
          <Pressable
            key={activity.slug}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            onPress={() => onSelect(activity.slug === "all" ? "all" : activity.slug)}
            style={[
              styles.selectorItem,
              selected && { backgroundColor: theme.accent, borderColor: theme.accent },
            ]}
          >
            <SportIcon sportId={activity.slug} size={16} color={color} />
            <Text style={[styles.selectorLabel, selected && styles.selectorLabelSelected]}>
              {activity.name}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

export function SportThemeBackdrop({ neutral = false }: { neutral?: boolean }) {
  const { activeTheme, reducedMotion } = useSportTheme();
  const theme = neutral ? SPORT_THEMES.all : activeTheme;
  const progress = useRef(new Animated.Value(1)).current;
  const previousTint = useRef(theme.tint);
  const [fromTint, setFromTint] = useState(theme.tint);

  useEffect(() => {
    if (previousTint.current === theme.tint) return;
    const oldTint = previousTint.current;
    previousTint.current = theme.tint;
    setFromTint(oldTint);
    progress.setValue(0);
    if (reducedMotion) {
      progress.setValue(1);
      return;
    }
    Animated.timing(progress, {
      toValue: 1,
      duration: 360,
      useNativeDriver: false,
    }).start();
  }, [progress, reducedMotion, theme.tint]);

  const backgroundColor = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [fromTint, theme.tint],
  });
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor, opacity: 0.1 }]} />
      <View style={[styles.glow, { backgroundColor: theme.accent }]} />
      <View style={[styles.glowSecondary, { backgroundColor: theme.accent }]} />
    </View>
  );
}

export function AppCard({ children, style }: { children: ReactNode; style?: object }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function SportBadge({ sportId, label }: { sportId: string; label: string }) {
  const theme = getSportTheme(sportId);
  return (
    <View style={[styles.badge, { borderColor: `${theme.accent}66`, backgroundColor: `${theme.tint}CC` }]}>
      <SportIcon sportId={sportId} size={14} color={theme.accent} />
      <Text style={[styles.badgeText, { color: theme.accent }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  selector: { flexDirection: "row", gap: 8, paddingVertical: 10, paddingRight: 20 },
  selectorItem: {
    minHeight: 40,
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "#344153",
    backgroundColor: "#141D29",
    paddingHorizontal: 13,
  },
  selectorLabel: { color: "#D1D5DB", fontSize: 12, fontWeight: "700" },
  selectorLabelSelected: { color: "#080D16" },
  glow: {
    position: "absolute",
    top: -150,
    right: -120,
    width: 370,
    height: 370,
    borderRadius: 200,
    opacity: 0.09,
  },
  glowSecondary: {
    position: "absolute",
    top: "38%",
    left: -230,
    width: 320,
    height: 320,
    borderRadius: 180,
    opacity: 0.045,
  },
  card: {
    backgroundColor: "#141D29",
    borderColor: "#283445",
    borderWidth: 1,
    borderRadius: 18,
    padding: 16,
  },
  badge: {
    alignSelf: "flex-start",
    minHeight: 28,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
  },
  badgeText: { fontSize: 11, fontWeight: "800" },
});
