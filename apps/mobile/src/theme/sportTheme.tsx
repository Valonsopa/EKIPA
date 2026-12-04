/**
 * @deprecated Legacy sport theme. Sports no longer recolour any chrome (spec 2.5): every entry of
 * `SPORT_THEMES` and `useSportTheme().activeTheme` now returns the brand accent. Kept only so the screens that
 * still import these names compile; the screen rebuild replaces them with `src/theme` (tokens, `SportTag`,
 * `ChipRow`, `Icon`) and deletes this file. The sport filter will become local state on each screen.
 */
import * as SecureStore from "expo-secure-store";
import { ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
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
import { useReducedMotion } from "./motion";
import { SPORT_ALIASES, sportIconName } from "./sports";
import { brand, legacyDark, radius, space } from "./tokens";
import { FilterChip } from "./ui/Chip";
import { Icon } from "./ui/Icon";
import { SportTag } from "./ui/SportTag";

/** @deprecated Sports have no colours. Both fields are brand/legacy values for every sport. */
export type SportTheme = {
  id: string;
  accent: string;
  tint: string;
};

function brandTheme(id: string): SportTheme {
  return { id, accent: brand[500], tint: legacyDark.raised };
}

/** @deprecated Every sport maps to the same brand theme. Use `sportIconName` / `SportTag` for sport identity. */
export const SPORT_THEMES: Record<string, SportTheme> = {
  all: brandTheme("all"),
  football: brandTheme("football"),
  basketball: brandTheme("basketball"),
  volleyball: brandTheme("volleyball"),
  tennis: brandTheme("tennis"),
  running: brandTheme("running"),
  esports: brandTheme("esports"),
  swimming: brandTheme("swimming"),
  cycling: brandTheme("cycling"),
};

const THEME_ALIASES: Record<string, string> = {
  ...SPORT_ALIASES,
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

/** @deprecated Returns the brand theme for every sport. */
export function getSportTheme(sportId: string | null | undefined): SportTheme {
  const resolvedId = THEME_ALIASES[sportId ?? ""] ?? sportId ?? "all";
  return SPORT_THEMES[resolvedId] ?? SPORT_THEMES.all;
}

/** @deprecated Holds the legacy global browsing sport until each screen owns its own filter. */
export function SportThemeProvider({ children }: { children: ReactNode }) {
  const [activeSportId, setActiveSportId] = useState("all");
  const [persistenceFailed, setPersistenceFailed] = useState(false);
  const reducedMotion = useReducedMotion();
  const loaded = useRef(false);
  const changedBeforeLoad = useRef(false);
  const activeSportRef = useRef(activeSportId);
  activeSportRef.current = activeSportId;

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

/** @deprecated `activeTheme` is always the brand theme. Use tokens from `src/theme` directly. */
export function useSportTheme() {
  const context = useContext(SportThemeContext);
  if (!context) throw new Error("useSportTheme must be used within SportThemeProvider");
  return context;
}

/** @deprecated Use `<Icon name={sportIconName(slug)} />` or `SportTag`. */
export function SportIcon({
  sportId,
  size = 20,
  color = legacyDark.text,
}: {
  sportId: string;
  size?: number;
  color?: string;
}) {
  return <Icon name={sportIconName(sportId)} size={size} color={color} />;
}

/** @deprecated Use `ChipRow` (local filter state per screen). Chips are ink-selected, never sport-coloured. */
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
      {options.map((activity) => (
        <FilterChip
          key={activity.slug}
          label={activity.name}
          icon={activity.slug === "all" ? undefined : sportIconName(activity.slug)}
          selected={selectedSportId === activity.slug}
          onPress={() => onSelect(activity.slug === "all" ? "all" : activity.slug)}
        />
      ))}
    </ScrollView>
  );
}

/** @deprecated No more tint washes or glows (spec 1 "Never"). Renders nothing. */
export function SportThemeBackdrop(_props: { neutral?: boolean }) {
  return null;
}

/** @deprecated Legacy dark card for not-yet-rebuilt screens. New screens use rows on `surface`. */
export function AppCard({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

/** @deprecated Use `SportTag`. */
export function SportBadge({ sportId, label }: { sportId: string; label: string }) {
  return <SportTag sport={{ slug: sportId, name: label }} />;
}

const styles = StyleSheet.create({
  selector: { flexDirection: "row", gap: space[2], paddingVertical: space[2], paddingRight: space[5] },
  card: {
    backgroundColor: legacyDark.surface,
    borderColor: legacyDark.border,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: space[4],
  },
});
