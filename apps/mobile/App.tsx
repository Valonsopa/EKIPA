import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { getCopy, type Locale } from "@ekipa/i18n";
import { AuthScreen } from "./src/auth/AuthScreen";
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

const LOCALES: Locale[] = ["sq", "mk", "en"];

function getDeviceLocale(): Locale {
  const language = Intl.DateTimeFormat().resolvedOptions().locale.toLowerCase();
  if (language.startsWith("mk")) return "mk";
  if (language.startsWith("en")) return "en";
  return "sq";
}

export default function App() {
  const [locale, setLocale] = useState<Locale>(getDeviceLocale);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [screen, setScreen] = useState<
    "home" | "auth" | "profile" | "search" | "matches" | "squads" | "teams"
  >("home");
  const [selectedActivitySlugs, setSelectedActivitySlugs] = useState<string[]>([]);
  const [matchQuery, setMatchQuery] = useState("");
  const [friends, setFriends] = useState<SocialUser[]>([]);
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [sessionChecking, setSessionChecking] = useState(true);
  const [sessionStorageError, setSessionStorageError] = useState(false);
  const copy = getCopy(locale);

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
    setScreen("home");
  }

  if (sessionChecking) {
    return (
      <View style={styles.sessionLoading}>
        <StatusBar style="light" />
        <Text style={styles.wordmark}>EKIPA</Text>
      </View>
    );
  }
  if (screen === "auth") {
    return (
      <AuthScreen
        locale={locale}
        initialMode={authMode}
        onAuthenticated={() => setScreen("profile")}
        onClose={() => setScreen("home")}
      />
    );
  }
  if (screen === "profile") {
    return (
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
        onLocaleChange={setLocale}
      />
    );
  }
  if (screen === "search") {
    return (
      <PlayerSearchScreen
        locale={locale}
        activities={activities}
        onClose={() => setScreen("profile")}
        onSessionExpired={() => void returnHome()}
        onOpenMatches={(query) => {
          setMatchQuery(query);
          setScreen("matches");
        }}
      />
    );
  }
  if (screen === "matches") {
    return (
      <MatchScreen
        locale={locale}
        activities={activities}
        selectedActivitySlugs={selectedActivitySlugs}
        friends={friends}
        initialQuery={matchQuery}
        onClose={() => setScreen("profile")}
        onSessionExpired={() => void returnHome()}
      />
    );
  }
  if (screen === "squads") {
    return (
      <CasualSquadScreen
        locale={locale}
        activities={activities}
        selectedActivitySlugs={selectedActivitySlugs}
        onClose={() => setScreen("profile")}
        onSessionExpired={() => void returnHome()}
      />
    );
  }
  if (screen === "teams") {
    return (
      <OfficialTeamScreen
        locale={locale}
        activities={activities}
        selectedActivitySlugs={selectedActivitySlugs}
        onClose={() => setScreen("profile")}
        onSessionExpired={() => void returnHome()}
      />
    );
  }

  return (
    <View style={styles.screen}>
      <StatusBar style="light" />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.topBar}>
          <Text style={styles.wordmark}>EKIPA</Text>
          <View style={styles.languagePicker} accessibilityRole="radiogroup">
            {LOCALES.map((item) => (
              <Pressable
                key={item}
                accessibilityRole="radio"
                accessibilityState={{ selected: locale === item }}
                accessibilityLabel={copy.languageNames[item]}
                onPress={() => setLocale(item)}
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
          <Text style={styles.subtitle}>{copy.homeSubtitle}</Text>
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
            <ActivityIndicator color="#c7f36b" />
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
          <View style={styles.activityList}>
            {activities.map((activity) => (
              <View key={activity.slug} style={styles.activityCard}>
                <View style={styles.cardHeader}>
                  <View style={styles.iconBadge}>
                    <Text style={styles.iconText}>
                      {activity.iconKey === "counter-strike" ? "CS" : "●"}
                    </Text>
                  </View>
                  {activity.pilot && (
                    <Text style={styles.pilotBadge}>{copy.pilot}</Text>
                  )}
                </View>
                <Text style={styles.activityName}>{activity.name}</Text>
                <Text style={styles.activityDescription}>
                  {activity.description}
                </Text>
                <View style={styles.formatList}>
                  {activity.formats.map((format) => (
                    <View key={format.code} style={styles.formatChip}>
                      <Text style={styles.formatText}>{format.name}</Text>
                    </View>
                  ))}
                </View>
              </View>
            ))}
          </View>
        )}
        <Text style={styles.footer}>{copy.footer}</Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  sessionLoading: {
    flex: 1,
    backgroundColor: "#11140f",
    alignItems: "center",
    justifyContent: "center",
  },
  screen: { flex: 1, backgroundColor: "#11140f" },
  content: { paddingHorizontal: 22, paddingTop: 58, paddingBottom: 36 },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  wordmark: { color: "#f4f6ed", fontSize: 20, fontWeight: "900", letterSpacing: 3 },
  languagePicker: {
    flexDirection: "row",
    borderRadius: 999,
    padding: 3,
    backgroundColor: "#242820",
  },
  languageButton: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999 },
  languageButtonSelected: { backgroundColor: "#c7f36b" },
  languageText: { color: "#aeb4a3", fontSize: 11, fontWeight: "700" },
  languageTextSelected: { color: "#151a10" },
  hero: { paddingTop: 56, paddingBottom: 42 },
  eyebrow: { color: "#c7f36b", fontSize: 12, fontWeight: "800", letterSpacing: 2 },
  title: { color: "#f4f6ed", fontSize: 42, fontWeight: "800", lineHeight: 48, marginTop: 12 },
  subtitle: { color: "#aeb4a3", fontSize: 16, lineHeight: 24, marginTop: 14, maxWidth: 340 },
  authActions: { flexDirection: "row", gap: 10, marginTop: 22 },
  authButton: { borderWidth: 1, borderColor: "#41483a", borderRadius: 12, paddingVertical: 11, paddingHorizontal: 17 },
  authButtonText: { color: "#e5e9dd", fontSize: 13, fontWeight: "700" },
  authButtonPrimary: { backgroundColor: "#c7f36b", borderRadius: 12, paddingVertical: 11, paddingHorizontal: 17 },
  authButtonPrimaryText: { color: "#151a10", fontSize: 13, fontWeight: "800" },
  sessionError: { color: "#ff9d8e", fontSize: 12, marginTop: 10 },
  sectionHeading: { marginBottom: 18 },
  sectionTitle: { color: "#f4f6ed", fontSize: 22, fontWeight: "700" },
  sectionCaption: { color: "#848b7c", fontSize: 13, marginTop: 5 },
  activityList: { gap: 12 },
  activityCard: {
    backgroundColor: "#1d211a",
    borderColor: "#2b3125",
    borderWidth: 1,
    borderRadius: 18,
    padding: 17,
  },
  cardHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  iconBadge: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: "#2d3820",
    alignItems: "center",
    justifyContent: "center",
  },
  iconText: { color: "#c7f36b", fontSize: 13, fontWeight: "900" },
  pilotBadge: {
    overflow: "hidden",
    color: "#c7f36b",
    backgroundColor: "#2d3820",
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.8,
  },
  activityName: { color: "#f4f6ed", fontSize: 19, fontWeight: "700", marginTop: 14 },
  activityDescription: { color: "#aeb4a3", fontSize: 13, lineHeight: 20, marginTop: 5 },
  formatList: { flexDirection: "row", flexWrap: "wrap", gap: 7, marginTop: 14 },
  formatChip: {
    backgroundColor: "#282d24",
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  formatText: { color: "#d8ddcf", fontSize: 11, fontWeight: "600" },
  stateCard: {
    minHeight: 150,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    backgroundColor: "#1d211a",
    borderColor: "#2b3125",
    borderWidth: 1,
    borderRadius: 18,
    padding: 20,
  },
  stateTitle: { color: "#f4f6ed", fontSize: 17, fontWeight: "700" },
  stateText: { color: "#aeb4a3", fontSize: 14, textAlign: "center", lineHeight: 20 },
  retryButton: { marginTop: 3, borderRadius: 999, backgroundColor: "#c7f36b", paddingHorizontal: 17, paddingVertical: 10 },
  retryText: { color: "#151a10", fontSize: 13, fontWeight: "800" },
  footer: { color: "#62695c", fontSize: 11, textAlign: "center", marginTop: 28 },
});
