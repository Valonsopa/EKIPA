import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { getCopy, type Locale } from "@ekipa/i18n";
import type { Activity, Profile } from "../api";
import {
  getMyProfile,
  logout,
  SessionExpiredError,
  updateMyActivities,
  updateMyProfile,
} from "../api";

type Props = {
  locale: Locale;
  activities: Activity[];
  onLoggedOut: () => void;
  onSearch: () => void;
  onLocaleChange: (locale: Locale) => void;
};

const LOCALES: Locale[] = ["sq", "mk", "en"];
const VISIBILITIES: Profile["visibility"][] = ["PUBLIC", "FRIENDS", "PRIVATE"];

export function ProfileScreen({ locale, activities, onLoggedOut, onSearch, onLocaleChange }: Props) {
  const copy = getCopy(locale);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [city, setCity] = useState("");
  const [bio, setBio] = useState("");
  const [visibility, setVisibility] = useState<Profile["visibility"]>("PUBLIC");
  const [selectedActivities, setSelectedActivities] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function loadProfile() {
    setLoading(true);
    setError("");
    try {
      const result = await getMyProfile();
      setProfile(result);
      setDisplayName(result.displayName);
      setCity(result.city ?? "");
      setBio(result.bio ?? "");
      setVisibility(result.visibility);
      setSelectedActivities(result.activitySlugs);
      onLocaleChange(result.locale);
    } catch (reason) {
      if (reason instanceof SessionExpiredError) {
        onLoggedOut();
      } else {
        setError(copy.profileError);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadProfile();
  }, []);

  async function saveProfile() {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await updateMyProfile({
        displayName,
        city,
        bio,
        locale,
        visibility,
      });
      setProfile(result);
      setNotice(copy.saveSuccess);
    } catch (reason) {
      if (reason instanceof SessionExpiredError) {
        onLoggedOut();
      } else {
        setError(copy.profileError);
      }
    } finally {
      setBusy(false);
    }
  }

  async function saveActivities() {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await updateMyActivities(selectedActivities);
      setProfile(result);
      setNotice(copy.saveSuccess);
    } catch (reason) {
      if (reason instanceof SessionExpiredError) {
        onLoggedOut();
      } else {
        setError(copy.profileError);
      }
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    setBusy(true);
    setError("");
    try {
      await logout();
      onLoggedOut();
    } catch (reason) {
      if (reason instanceof SessionExpiredError) {
        onLoggedOut();
      } else {
        setError(copy.profileError);
      }
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color="#c7f36b" />
        <Text style={styles.bodyText}>{copy.profileLoading}</Text>
      </View>
    );
  }

  if (!profile) {
    return (
      <View style={styles.centered}>
        <Text style={styles.bodyText}>{error || copy.profileError}</Text>
        <ActionButton label={copy.retry} onPress={() => void loadProfile()} disabled={busy} />
        <ActionButton label={copy.close} onPress={onLoggedOut} disabled={busy} secondary />
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.screen} keyboardShouldPersistTaps="handled">
      <View style={styles.top}>
        <Text style={styles.wordmark}>EKIPA</Text>
        <Pressable accessibilityRole="button" disabled={busy} onPress={() => void signOut()}>
          <Text style={styles.signOut}>{copy.logout}</Text>
        </Pressable>
      </View>
      <Text style={styles.title}>{copy.profileTitle}</Text>
      <Pressable accessibilityRole="button" onPress={onSearch} style={styles.searchLink}>
        <Text style={styles.searchLinkText}>{copy.explorePlayers}</Text>
      </Pressable>
      <View style={styles.identity}>
        <Text style={styles.username}>@{profile.username}</Text>
        {profile.emailVerified && <Text style={styles.verified}>{copy.emailVerified}</Text>}
      </View>

      <TextInput
        onChangeText={setDisplayName}
        placeholder={copy.displayName}
        placeholderTextColor="#72796b"
        style={styles.input}
        value={displayName}
      />
      <TextInput
        onChangeText={setCity}
        placeholder={copy.city}
        placeholderTextColor="#72796b"
        style={styles.input}
        value={city}
      />
      <TextInput
        multiline
        onChangeText={setBio}
        placeholder={copy.bio}
        placeholderTextColor="#72796b"
        style={[styles.input, styles.bio]}
        value={bio}
      />

      <Text style={styles.label}>{copy.languageLabel}</Text>
      <View style={styles.optionRow}>
        {LOCALES.map((item) => (
          <OptionButton
            key={item}
            label={item.toUpperCase()}
            selected={locale === item}
            onPress={() => onLocaleChange(item)}
          />
        ))}
      </View>

      <Text style={styles.label}>{copy.visibility}</Text>
      <View style={styles.optionRow}>
        {VISIBILITIES.map((item) => (
          <OptionButton
            key={item}
            label={
              item === "PUBLIC"
                ? copy.public
                : item === "FRIENDS"
                  ? copy.friendsOnly
                  : copy.private
            }
            selected={visibility === item}
            onPress={() => setVisibility(item)}
          />
        ))}
      </View>

      <ActionButton label={busy ? copy.loading : copy.saveProfile} onPress={() => void saveProfile()} disabled={busy} />

      <Text style={styles.label}>{copy.activitiesTitle}</Text>
      <View style={styles.optionRow}>
        {activities.map((activity) => (
          <OptionButton
            key={activity.slug}
            label={activity.name}
            selected={selectedActivities.includes(activity.slug)}
            onPress={() =>
              setSelectedActivities((current) =>
                current.includes(activity.slug)
                  ? current.filter((slug) => slug !== activity.slug)
                  : [...current, activity.slug],
              )
            }
          />
        ))}
      </View>
      <ActionButton label={busy ? copy.loading : copy.saveSports} onPress={() => void saveActivities()} disabled={busy} />

      {notice ? <Text style={styles.success}>{notice}</Text> : null}
      {error ? <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text> : null}
    </ScrollView>
  );
}

function OptionButton({
  label,
  onPress,
  selected,
}: {
  label: string;
  onPress: () => void;
  selected: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.option, selected && styles.optionSelected]}
    >
      <Text style={[styles.optionText, selected && styles.optionTextSelected]}>{label}</Text>
    </Pressable>
  );
}

function ActionButton({
  disabled,
  label,
  onPress,
  secondary = false,
}: {
  disabled: boolean;
  label: string;
  onPress: () => void;
  secondary?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.submit, secondary && styles.secondarySubmit, disabled && styles.disabled]}
    >
      <Text style={[styles.submitText, secondary && styles.secondaryText]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flexGrow: 1, backgroundColor: "#11140f", padding: 22, paddingTop: 58, paddingBottom: 40 },
  centered: { flex: 1, backgroundColor: "#11140f", alignItems: "center", justifyContent: "center", padding: 24, gap: 12 },
  top: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  wordmark: { color: "#f4f6ed", fontSize: 20, fontWeight: "900", letterSpacing: 3 },
  signOut: { color: "#c7f36b", fontSize: 13, fontWeight: "700" },
  title: { color: "#f4f6ed", fontSize: 30, fontWeight: "800", marginTop: 38 },
  searchLink: { alignSelf: "flex-start", marginTop: 9, paddingVertical: 6 },
  searchLinkText: { color: "#c7f36b", fontSize: 13, fontWeight: "700" },
  identity: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 8, marginBottom: 24 },
  username: { color: "#9da592", fontSize: 14 },
  verified: { color: "#c7f36b", fontSize: 11, fontWeight: "700" },
  input: {
    backgroundColor: "#1d211a",
    borderColor: "#343a2f",
    borderWidth: 1,
    borderRadius: 13,
    color: "#f4f6ed",
    fontSize: 15,
    paddingHorizontal: 15,
    paddingVertical: 13,
    marginBottom: 10,
  },
  bio: { minHeight: 88, textAlignVertical: "top" },
  label: { color: "#dce1d4", fontSize: 14, fontWeight: "700", marginTop: 21, marginBottom: 11 },
  optionRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  option: { backgroundColor: "#242820", borderColor: "#343a2f", borderWidth: 1, borderRadius: 999, paddingHorizontal: 13, paddingVertical: 9 },
  optionSelected: { backgroundColor: "#c7f36b", borderColor: "#c7f36b" },
  optionText: { color: "#c1c7b8", fontSize: 12, fontWeight: "600" },
  optionTextSelected: { color: "#151a10" },
  submit: { backgroundColor: "#c7f36b", alignItems: "center", borderRadius: 13, paddingVertical: 15, marginTop: 16 },
  secondarySubmit: { backgroundColor: "transparent", borderWidth: 1, borderColor: "#41483a" },
  disabled: { opacity: 0.55 },
  submitText: { color: "#151a10", fontSize: 14, fontWeight: "800" },
  secondaryText: { color: "#dce1d4" },
  success: { color: "#c7f36b", fontSize: 13, marginTop: 14 },
  error: { color: "#ff9d8e", fontSize: 13, marginTop: 14 },
  bodyText: { color: "#aeb4a3", fontSize: 14, textAlign: "center" },
});
