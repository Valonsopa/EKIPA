import { StatusBar } from "expo-status-bar";
import * as SecureStore from "expo-secure-store";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { BackHandler, StyleSheet, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import type { Locale } from "@ekipa/i18n";
import { AppContext, type AppContextValue, type Route, type TabRoute } from "./src/app/AppContext";
import { CitySheet } from "./src/app/CitySheet";
import { SquadsRoute, TeamMatchesRoute, TournamentsRoute, VenuesRoute } from "./src/app/routeScreens";
import { AuthFlow } from "./src/auth/AuthScreen";
import { clearSession, fetchActivities, getMyProfile, logout, readSession, setApiLocale, SessionExpiredError, updateMyProfile, type Activity, type Profile } from "./src/api";
import { HomeScreen } from "./src/home/HomeScreen";
import { LOCALE_STORAGE_KEY, getDeviceLocale, isLocale } from "./src/i18n/locale";
import { CITY_SERVER_NAMES, cityIdOf, type CityId } from "./src/lib/cities";
import { MatchCreateScreen } from "./src/matches/MatchCreateScreen";
import { MatchDetailScreen } from "./src/matches/MatchDetailScreen";
import { MatchesScreen } from "./src/matches/MatchesScreen";
import { NotificationsScreen } from "./src/notifications/NotificationsScreen";
import { ConversationScreen, InboxScreen } from "./src/messages/MessageScreens";
import { ChatsScreen } from "./src/chats/ChatsScreen";
import { StoryCreateScreen, StoryViewerScreen } from "./src/stories/StoryScreens";
import { LeaderboardScreen } from "./src/profile/LeaderboardScreen";
import { PlayerProfileScreen } from "./src/profile/PlayerProfileScreen";
import { ProfileCompletionScreen, ProfileDetailsScreen } from "./src/profile/ProfileDetailsScreens";
import { EsportsScreen, FriendsScreen, LookingToPlayScreen, ProfileEditScreen, ProfileSportsScreen, SafetyScreen, SettingsScreen } from "./src/profile/ProfileSubScreens";
import { ProfileScreen } from "./src/profile/ProfileScreen";
import { SearchScreen } from "./src/search/SearchScreen";
import { OfficialTeamScreen } from "./src/teams/OfficialTeamScreen";
import { AppText, FontsReadyProvider, TabBar, ToastProvider, color, mainTabs, useAppFonts } from "./src/theme";

const CITY_STORAGE_KEY = "ekipa.city";
const TAB_ROUTES: readonly TabRoute[] = ["home", "matches", "teams", "chats", "profile"];

export default function App() {
  return (
    <SafeAreaProvider>
      <FontGate>
        <ToastProvider>
          <Root />
        </ToastProvider>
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

function Root() {
  const [locale, setLocaleState] = useState<Locale>(getDeviceLocale);
  const [session, setSession] = useState<"checking" | "signedOut" | "signedIn">("checking");
  const [signInReason, setSignInReason] = useState<"sessionExpired" | "storage" | null>(null);

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next);
    SecureStore.setItemAsync(LOCALE_STORAGE_KEY, next).catch(() => undefined);
  }, []);

  useEffect(() => {
    setApiLocale(locale);
  }, [locale]);

  useEffect(() => {
    let active = true;
    SecureStore.getItemAsync(LOCALE_STORAGE_KEY)
      .then((saved) => {
        if (active && isLocale(saved)) setLocaleState(saved);
      })
      .catch(() => undefined);
    readSession()
      .then((tokens) => {
        if (active) setSession(tokens ? "signedIn" : "signedOut");
      })
      .catch(() => {
        if (!active) return;
        setSignInReason("storage");
        setSession("signedOut");
      });
    return () => {
      active = false;
    };
  }, []);

  const signedOut = useCallback((notice: "sessionExpired" | null) => {
    clearSession().catch(() => undefined);
    setSignInReason(notice);
    setSession("signedOut");
  }, []);

  if (session === "checking") {
    return (
      <View style={[styles.paper, styles.center]}>
        <StatusBar style="dark" />
        <AppText variant="wordmark">EKIPA</AppText>
      </View>
    );
  }
  if (session === "signedOut") {
    return (
      <AuthFlow
        locale={locale}
        onChangeLocale={setLocale}
        notice={signInReason}
        onSignedIn={() => {
          setSignInReason(null);
          setSession("signedIn");
        }}
      />
    );
  }
  return <SignedInApp locale={locale} setLocale={setLocale} onSignedOut={signedOut} />;
}

function SignedInApp({
  locale,
  setLocale,
  onSignedOut,
}: {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  onSignedOut: (notice: "sessionExpired" | null) => void;
}) {
  const [stack, setStack] = useState<Route[]>([{ name: "home" }]);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [me, setMe] = useState<Profile | null>(null);
  const [savedCity, setSavedCity] = useState<CityId | null | undefined>(undefined);
  const [cityPickerOpen, setCityPickerOpen] = useState(false);

  const onSessionExpired = useCallback(() => onSignedOut("sessionExpired"), [onSignedOut]);

  const refreshMe = useCallback(async () => {
    try {
      setMe(await getMyProfile());
    } catch (reason) {
      if (reason instanceof SessionExpiredError) onSessionExpired();
    }
  }, [onSessionExpired]);

  useEffect(() => {
    void refreshMe();
    SecureStore.getItemAsync(CITY_STORAGE_KEY)
      .then((value) => setSavedCity(cityIdOf(value)))
      .catch(() => setSavedCity(null));
  }, [refreshMe]);

  useEffect(() => {
    let active = true;
    fetchActivities(locale)
      .then((items) => {
        if (active) setActivities(items);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [locale]);

  const city: CityId | null = savedCity ?? cityIdOf(me?.city) ?? null;
  // First launch with no city on the profile: ask once (never inferred from GPS).
  useEffect(() => {
    if (me && savedCity === null && !cityIdOf(me.city)) setCityPickerOpen(true);
  }, [me, savedCity]);

  const setCity = useCallback(
    (next: CityId) => {
      setSavedCity(next);
      SecureStore.setItemAsync(CITY_STORAGE_KEY, next).catch(() => undefined);
      // The Home choice is also the profile city, so Edit profile and other players see the same place. A failure
      // here is harmless: Home keeps the choice on this phone.
      if (cityIdOf(me?.city) !== next) {
        updateMyProfile({ city: CITY_SERVER_NAMES[next] })
          .then(refreshMe)
          .catch(() => undefined);
      }
    },
    [me?.city, refreshMe],
  );

  const push = useCallback((route: Route) => setStack((current) => [...current, route]), []);
  const back = useCallback(() => setStack((current) => (current.length > 1 ? current.slice(0, -1) : current)), []);
  const goTab = useCallback((tab: TabRoute) => setStack([{ name: tab }]), []);

  useEffect(() => {
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      if (stack.length > 1) {
        back();
        return true;
      }
      if (stack[0]?.name !== "home") {
        goTab("home");
        return true;
      }
      return false;
    });
    return () => subscription.remove();
  }, [back, goTab, stack]);

  const signOut = useCallback(async () => {
    try {
      await logout();
    } catch {
      // Signing out locally still works when the server cannot be reached.
    }
    onSignedOut(null);
  }, [onSignedOut]);

  const value = useMemo<AppContextValue>(
    () => ({
      locale,
      setLocale,
      activities,
      me,
      refreshMe,
      city,
      setCity,
      push,
      back,
      goTab,
      stack,
      onSessionExpired,
      signOut,
    }),
    [activities, back, city, goTab, locale, me, onSessionExpired, push, refreshMe, setCity, setLocale, signOut, stack],
  );

  const route = stack[stack.length - 1] ?? { name: "home" };
  const rootTab: TabRoute = TAB_ROUTES.includes(stack[0]?.name as TabRoute) ? (stack[0].name as TabRoute) : "home";
  // A tab screen opened from a sub-screen keeps the tab bar, shows that tab
  // as active and gets a back arrow (SearchScreen reads the stack), so it is never a dead end.
  const routeIsTab = TAB_ROUTES.includes(route.name as TabRoute);
  const activeTab: TabRoute = routeIsTab ? (route.name as TabRoute) : rootTab;
  const showTabBar = stack.length === 1 || routeIsTab;

  return (
    <AppContext.Provider value={value}>
      <View style={styles.paper}>
        <StatusBar style="dark" />
        <View style={styles.fill}>{renderRoute(route, () => setCityPickerOpen(true))}</View>
        {showTabBar ? <TabBar tabs={mainTabs(locale)} activeKey={activeTab} onSelect={goTab} testID="tab-bar" /> : null}
        <CitySheet
          visible={cityPickerOpen}
          locale={locale}
          selected={city}
          onSelect={(next) => {
            setCity(next);
            setCityPickerOpen(false);
          }}
          onClose={() => setCityPickerOpen(false)}
        />
      </View>
    </AppContext.Provider>
  );
}

function renderRoute(route: Route, openCityPicker: () => void): ReactNode {
  switch (route.name) {
    case "home":
      return <HomeScreen onChooseCity={openCityPicker} />;
    case "matches":
      return <MatchesScreen />;
    case "matchDetail":
      return <MatchDetailScreen key={route.matchId} matchId={route.matchId} />;
    case "matchCreate":
      return <MatchCreateScreen venue={route.venue} />;
    case "teams":
      return <OfficialTeamScreen />;
    case "search":
      return <SearchScreen autoFocus={route.autoFocus} />;
    case "chats":
      return <ChatsScreen />;
    case "storyViewer":
      return <StoryViewerScreen key={route.userId} userId={route.userId} />;
    case "storyCreate":
      return <StoryCreateScreen />;
    case "profile":
      return <ProfileScreen />;
    case "venues":
      return <VenuesRoute />;
    case "squads":
      return <SquadsRoute />;
    case "teamMatches":
      return <TeamMatchesRoute />;
    case "tournaments":
      return <TournamentsRoute />;
    case "profileEdit":
      return <ProfileEditScreen />;
    case "playerProfile":
      return <PlayerProfileScreen playerId={route.playerId} />;
    case "notifications":
      return <NotificationsScreen />;
    case "inbox":
      return <InboxScreen />;
    case "conversation":
      return <ConversationScreen conversationId={route.conversationId} title={route.title} />;
    case "leaderboard":
      return <LeaderboardScreen />;
    case "profileDetails":
      return <ProfileDetailsScreen />;
    case "profileCompletion":
      return <ProfileCompletionScreen />;
    case "profileSports":
      return <ProfileSportsScreen />;
    case "lookingToPlay":
      return <LookingToPlayScreen />;
    case "friends":
      return <FriendsScreen />;
    case "settings":
      return <SettingsScreen />;
    case "esports":
      return <EsportsScreen />;
    case "safety":
      return <SafetyScreen />;
  }
}

const styles = StyleSheet.create({
  paper: { flex: 1, backgroundColor: color.bg },
  fill: { flex: 1 },
  center: { alignItems: "center", justifyContent: "center" },
});
