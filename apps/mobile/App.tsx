import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import * as SecureStore from "expo-secure-store";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import type { ReactNode } from "react";
import { getCopy, type Locale } from "@ekipa/i18n";
import { AuthScreen } from "./src/auth/AuthScreen";
import { LOCALE_STORAGE_KEY, LOCALES, getDeviceLocale, isLocale } from "./src/i18n/locale";
import { ExploreScreen, getActiveNavigationTab } from "./src/explore/ExploreScreen";
import { VenueSearchScreen } from "./src/explore/VenueSearchScreen";
import {
  clearSession,
  fetchActivities,
  readSession,
  type Activity,
  type SocialUser,
} from "./src/api";
import { ProfileScreen } from "./src/profile/ProfileScreen";
import { PlayerSearchScreen } from "./src/search/PlayerSearchScreen";
import { MatchScreen } from "./src/matches/MatchScreen";
import { CasualSquadScreen } from "./src/squads/CasualSquadScreen";
import { OfficialTeamScreen } from "./src/teams/OfficialTeamScreen";
import { TeamMatchScreen } from "./src/teams/TeamMatchScreen";
import { TournamentScreen } from "./src/tournaments/TournamentScreen";
import { BottomNavigation, type NavigationTab } from "./src/theme/components";
import { ActivityCard } from "./src/theme/components";
import { SportThemeBackdrop, SportThemeProvider, useSportTheme } from "./src/theme/sportTheme";
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText, FontsReadyProvider, color, useAppFonts } from "./src/theme";

export default function App() {
  return (
    <SafeAreaProvider>
      <FontGate>
        <SportThemeProvider>
          <AppContent />
        </SportThemeProvider>
      </FontGate>
    </SafeAreaProvider>
  );
}

/**
 * Shows a plain paper view until the fonts load (the native splash usually covers this). A failed or slow
 * font load falls back to system fonts and never blocks the app.
 */
function FontGate({ children }: { children: ReactNode }) {
  const fonts = useAppFonts();
  if (fonts === "loading") {
    return (
      <View style={styles.paper}>
        <StatusBar style="dark" />
      </View>
    );
  }
  return <FontsReadyProvider value={fonts === "loaded"}>{children}</FontsReadyProvider>;
}

/**
 * @deprecated Transitional frame for the not-yet-rebuilt dark screens: an opaque paper band under the status
 * bar (dark status-bar content, spec 2.1 / 4.3) so nothing is drawn under the clock or notch. Rebuilt screens
 * use `Screen` from src/theme instead.
 */
function StatusBand() {
  const insets = useSafeAreaInsets();
  return (
    <>
      <StatusBar style="dark" />
      <View style={[styles.paper, styles.statusBand, { height: insets.top }]} />
    </>
  );
}

function AppContent() {
  const [locale, setLocale] = useState<Locale>(getDeviceLocale);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [screen, setScreen] = useState<
    "welcome" | "auth" | "explore" | "profile" | "search" | "venues" | "matches" | "squads" | "teams" | "teamMatches" | "tournaments"
  >("welcome");
  const [selectedActivitySlugs, setSelectedActivitySlugs] = useState<string[]>([]);
  const [matchQuery, setMatchQuery] = useState("");
  const [friends, setFriends] = useState<SocialUser[]>([]);
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [sessionChecking, setSessionChecking] = useState(true);
  const [sessionStorageError, setSessionStorageError] = useState(false);
  const { persistenceFailed } = useSportTheme();
  const copy = getCopy(locale);

  async function changeLocale(nextLocale: Locale) {
    setLocale(nextLocale);
    try {
      await SecureStore.setItemAsync(LOCALE_STORAGE_KEY, nextLocale);
    } catch {
      // The language still changes for this session when the device store is unavailable.
    }
  }

  useEffect(() => {
    let active = true;
    void SecureStore.getItemAsync(LOCALE_STORAGE_KEY).then((saved) => {
      if (active && isLocale(saved)) {
        setLocale(saved);
      }
    }).catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  async function loadActivities(selectedLocale: Locale) {
    setLoading(true);
    setError(false);
    try {
      setActivities(await fetchActivities(selectedLocale));
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadActivities(locale);
  }, [locale]);

  useEffect(() => {
    let active = true;
    async function restoreSession() {
      try {
        const session = await readSession();
        if (active && session) setScreen("profile");
      } catch {
        if (active) setSessionStorageError(true);
      } finally {
        if (active) setSessionChecking(false);
      }
    }
    void restoreSession();
    return () => {
      active = false;
    };
  }, []);

  async function returnHome() {
    try {
      await clearSession();
    } catch {
      setSessionStorageError(true);
    }
    setScreen("welcome");
  }

  function navigateTab(tab: NavigationTab) {
    if (tab === "home") setScreen("explore");
    else if (tab === "explore") setScreen("search");
    else if (tab === "events") setScreen("matches");
    else if (tab === "teams") setScreen("teams");
    else setScreen("profile");
  }

  function authenticatedShell(
    tab: NavigationTab,
    content: ReactNode,
    neutralTheme = false,
  ) {
    return (
      <View style={styles.appShell}>
        <StatusBand />
        <SportThemeBackdrop neutral={neutralTheme} />
        <View style={styles.routeContent}>{content}</View>
        {persistenceFailed ? (
          <Text accessibilityLiveRegion="polite" style={styles.themeSaveError}>
            {copy.themeSaveError}
          </Text>
        ) : null}
        <BottomNavigation active={tab} locale={locale} onSelect={navigateTab} />
      </View>
    );
  }

  if (sessionChecking) {
    return (
      <View style={[styles.paper, styles.sessionLoading]}>
        <StatusBar style="dark" />
        <AppText variant="wordmark">EKIPA</AppText>
      </View>
    );
  }
  if (screen === "auth") {
    return (
      <View style={styles.appShell}>
        <StatusBand />
        <SportThemeBackdrop neutral />
        <View style={styles.routeContent}>
          <AuthScreen
            locale={locale}
            initialMode={authMode}
            onAuthenticated={() => setScreen("profile")}
            onClose={() => setScreen("welcome")}
          />
        </View>
      </View>
    );
  }
  if (screen === "profile") {
    return authenticatedShell("profile",
      <ProfileScreen
        locale={locale}
        activities={activities}
        onLoggedOut={() => void returnHome()}
        onSearch={(profileFriends) => {
          setFriends(profileFriends);
          setScreen("search");
        }}
        onMatches={(activitySlugs, profileFriends) => {
          setSelectedActivitySlugs(activitySlugs);
          setFriends(profileFriends);
          setMatchQuery("");
          setScreen("matches");
        }}
        onCasualSquads={(activitySlugs) => {
          setSelectedActivitySlugs(activitySlugs);
          setScreen("squads");
        }}
        onOfficialTeams={(activitySlugs) => {
          setSelectedActivitySlugs(activitySlugs);
          setScreen("teams");
        }}
        onActivitiesChange={setSelectedActivitySlugs}
        onLocaleChange={changeLocale}
      />,
      true,
    );
  }
  if (screen === "explore") {
    return authenticatedShell("home",
      <ExploreScreen
        locale={locale}
        activities={activities}
        onSearch={() => setScreen("search")}
        onMatches={() => setScreen("matches")}
        onCasualSquads={() => setScreen("squads")}
        onOfficialTeams={() => setScreen("teams")}
        onVenues={() => setScreen("venues")}
      />,
    );
  }
  if (screen === "venues") {
    return authenticatedShell(getActiveNavigationTab(screen),
      <VenueSearchScreen
        locale={locale}
        activities={activities}
        onClose={() => setScreen("explore")}
        onSessionExpired={() => void returnHome()}
      />,
    );
  }
  if (screen === "search") {
    return authenticatedShell(getActiveNavigationTab(screen),
      <PlayerSearchScreen
        locale={locale}
        activities={activities}
        onClose={() => setScreen("profile")}
        onSessionExpired={() => void returnHome()}
        onOpenMatches={(query) => {
          setMatchQuery(query);
          setScreen("matches");
        }}
      />,
    );
  }
  if (screen === "matches") {
    return authenticatedShell(getActiveNavigationTab(screen),
      <MatchScreen
        locale={locale}
        activities={activities}
        selectedActivitySlugs={selectedActivitySlugs}
        friends={friends}
        initialQuery={matchQuery}
        onClose={() => setScreen("profile")}
        onSessionExpired={() => void returnHome()}
      />,
    );
  }
  if (screen === "squads") {
    return authenticatedShell(getActiveNavigationTab(screen),
      <CasualSquadScreen
        locale={locale}
        activities={activities}
        selectedActivitySlugs={selectedActivitySlugs}
        onClose={() => setScreen("profile")}
        onSessionExpired={() => void returnHome()}
      />,
    );
  }
  if (screen === "teams") {
    return authenticatedShell(getActiveNavigationTab(screen),
      <OfficialTeamScreen
        locale={locale}
        activities={activities}
        selectedActivitySlugs={selectedActivitySlugs}
        onClose={() => setScreen("profile")}
        onSessionExpired={() => void returnHome()}
        onOpenTeamMatches={() => setScreen("teamMatches")}
        onOpenTournaments={() => setScreen("tournaments")}
      />,
    );
  }

  if (screen === "tournaments") {
    return authenticatedShell(getActiveNavigationTab("teams"),
      <TournamentScreen
        locale={locale}
        activities={activities}
        selectedActivitySlugs={selectedActivitySlugs}
        onClose={() => setScreen("teams")}
        onSessionExpired={() => void returnHome()}
      />,
    );
  }

  if (screen === "teamMatches") {
    return authenticatedShell(getActiveNavigationTab("teams"),
      <TeamMatchScreen
        locale={locale}
        onClose={() => setScreen("teams")}
        onSessionExpired={() => void returnHome()}
      />,
    );
  }

  return (
    <View style={styles.appShell}>
      <StatusBand />
      <SportThemeBackdrop neutral />
      <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
        <View style={styles.topBar}>
          <Text style={styles.wordmark}>EKIPA</Text>
          <View style={styles.languagePicker} accessibilityRole="radiogroup">
            {LOCALES.map((item) => (
              <Pressable
                key={item}
                accessibilityRole="radio"
                accessibilityState={{ selected: locale === item }}
                accessibilityLabel={copy.languageNames[item]}
                onPress={() => void changeLocale(item)}
                style={[
                  styles.languageButton,
                  locale === item && styles.languageButtonSelected,
                ]}
              >
                <Text
                  style={[
                    styles.languageText,
                    locale === item && styles.languageTextSelected,
                  ]}
                >
                  {item.toUpperCase()}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>

        <View style={styles.hero}>
          <Text style={styles.eyebrow}>{copy.homeEyebrow}</Text>
          <Text style={styles.title}>{copy.homeTitle}</Text>
          <Text style={styles.subtitle}>{copy.tagline} {"\n"}{copy.homeSubtitle}</Text>
          <View style={styles.authActions}>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setAuthMode("login");
                setScreen("auth");
              }}
              style={styles.authButton}
            >
              <Text style={styles.authButtonText}>{copy.signIn}</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setAuthMode("register");
                setScreen("auth");
              }}
              style={styles.authButtonPrimary}
            >
              <Text style={styles.authButtonPrimaryText}>{copy.signUp}</Text>
            </Pressable>
          </View>
          {sessionStorageError ? (
            <Text accessibilityLiveRegion="polite" style={styles.sessionError}>
              {copy.authError}
            </Text>
          ) : null}
        </View>

        <View style={styles.sectionHeading}>
          <Text style={styles.sectionTitle}>{copy.activitiesTitle}</Text>
          <Text style={styles.sectionCaption}>{copy.activitiesCaption}</Text>
        </View>

        {loading ? (
          <View style={styles.stateCard} accessibilityLiveRegion="polite">
            <ActivityIndicator color="#A78BFA" />
            <Text style={styles.stateText}>{copy.loading}</Text>
          </View>
        ) : error ? (
          <View style={styles.stateCard} accessibilityLiveRegion="polite">
            <Text style={styles.stateTitle}>{copy.errorTitle}</Text>
            <Text style={styles.stateText}>{copy.errorBody}</Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => void loadActivities(locale)}
              style={styles.retryButton}
            >
              <Text style={styles.retryText}>{copy.retry}</Text>
            </Pressable>
          </View>
        ) : activities.length === 0 ? (
          <View style={styles.stateCard}>
            <Text style={styles.stateText}>{copy.empty}</Text>
          </View>
        ) : (
          <View style={styles.activityGrid}>
            {activities.map((activity) => (
                <ActivityCard
                  key={activity.slug}
                  activity={activity}
                  pilotLabel={copy.pilot}
                />
            ))}
          </View>
        )}
        <Text style={styles.footer}>{copy.footer}</Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  paper: { flex: 1, backgroundColor: color.bg },
  statusBand: { flex: 0 },
  sessionLoading: {
    alignItems: "center",
    justifyContent: "center",
  },
  appShell: { flex: 1, backgroundColor: "#080D16" },
  scroll: { flex: 1 },
  routeContent: { flex: 1, minHeight: 0, zIndex: 1 },
  content: {
    width: "100%",
    maxWidth: 760,
    alignSelf: "center",
    flexGrow: 1,
    paddingHorizontal: 22,
    paddingTop: 28,
    paddingBottom: 36,
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  wordmark: { color: "#FFFFFF", fontSize: 20, fontWeight: "900", letterSpacing: 3 },
  languagePicker: {
    flexDirection: "row",
    borderRadius: 999,
    padding: 3,
    backgroundColor: "#141D29",
  },
  languageButton: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999 },
  languageButtonSelected: { backgroundColor: "#A78BFA" },
  languageText: { color: "#9CA3AF", fontSize: 11, fontWeight: "700" },
  languageTextSelected: { color: "#080D16" },
  hero: { paddingTop: 44, paddingBottom: 34 },
  eyebrow: { color: "#A78BFA", fontSize: 12, fontWeight: "800", letterSpacing: 2 },
  title: { color: "#FFFFFF", fontSize: 38, fontWeight: "800", lineHeight: 45, marginTop: 12 },
  subtitle: { color: "#9CA3AF", fontSize: 16, lineHeight: 24, marginTop: 14, maxWidth: 380 },
  authActions: { flexDirection: "row", gap: 10, marginTop: 22 },
  authButton: { minHeight: 44, borderWidth: 1, borderColor: "#344153", borderRadius: 12, paddingVertical: 11, paddingHorizontal: 17 },
  authButtonText: { color: "#D1D5DB", fontSize: 13, fontWeight: "700" },
  authButtonPrimary: { minHeight: 44, backgroundColor: "#A78BFA", borderRadius: 12, paddingVertical: 11, paddingHorizontal: 17 },
  authButtonPrimaryText: { color: "#080D16", fontSize: 13, fontWeight: "800" },
  sessionError: { color: "#FCA5A5", fontSize: 12, marginTop: 10 },
  themeSaveError: { color: "#FCD34D", textAlign: "center", fontSize: 12, paddingVertical: 5, zIndex: 1 },
  sectionHeading: { marginTop: 24, marginBottom: 14 },
  sectionTitle: { color: "#FFFFFF", fontSize: 22, fontWeight: "700" },
  sectionCaption: { color: "#9CA3AF", fontSize: 13, marginTop: 5 },
  activityGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  stateCard: {
    minHeight: 150,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    backgroundColor: "#141D29",
    borderColor: "#283445",
    borderWidth: 1,
    borderRadius: 18,
    padding: 20,
  },
  stateTitle: { color: "#FFFFFF", fontSize: 17, fontWeight: "700" },
  stateText: { color: "#9CA3AF", fontSize: 14, textAlign: "center", lineHeight: 20 },
  retryButton: { minHeight: 44, marginTop: 3, borderRadius: 999, backgroundColor: "#A78BFA", paddingHorizontal: 17, paddingVertical: 10, justifyContent: "center" },
  retryText: { color: "#080D16", fontSize: 13, fontWeight: "800" },
  footer: { color: "#6B7280", fontSize: 11, textAlign: "center", marginTop: 28 },
});
