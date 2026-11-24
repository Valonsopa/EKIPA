import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { getCopy, type Locale } from "@ekipa/i18n";
import {
  cancelCasualSquad,
  createCasualSquad,
  joinCasualSquad,
  leaveCasualSquad,
  listCasualSquads,
  SessionExpiredError,
  type Activity,
  type CasualSquad,
} from "../api";
import { PrimaryButton, ThemedInput as TextInput } from "../theme/components";
import { SportSelector, useSportTheme } from "../theme/sportTheme";

type Props = {
  locale: Locale;
  activities: Activity[];
  selectedActivitySlugs: string[];
  onClose: () => void;
  onSessionExpired: () => void;
};

const CAPACITIES = [3, 5, 7, 11] as const;

export function CasualSquadScreen({
  locale,
  activities,
  selectedActivitySlugs,
  onClose,
  onSessionExpired,
}: Props) {
  const copy = getCopy(locale);
  const { activeSportId, activeTheme, setActiveSport } = useSportTheme();
  const selectedActivities = useMemo(
    () => activities.filter((activity) => selectedActivitySlugs.includes(activity.slug)),
    [activities, selectedActivitySlugs],
  );
  const [activitySlug, setActivitySlug] = useState(selectedActivities[0]?.slug ?? "");
  const [formatCode, setFormatCode] = useState("");
  const [filterActivity, setFilterActivity] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [query, setQuery] = useState("");
  const [capacity, setCapacity] = useState<(typeof CAPACITIES)[number]>(5);
  const [squads, setSquads] = useState<CasualSquad[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [busySquadId, setBusySquadId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const createActivity = selectedActivities.find((activity) => activity.slug === activitySlug);
  const formats = createActivity?.formats ?? [];

  useEffect(() => {
    if (!formats.some((format) => format.code === formatCode)) {
      setFormatCode(formats[0]?.code ?? "");
    }
  }, [activitySlug, formatCode, formats]);

  useEffect(() => {
    if (activeSportId === "all") {
      setFilterActivity("");
    } else if (selectedActivities.some((activity) => activity.slug === activeSportId)) {
      setActivitySlug(activeSportId);
      setFilterActivity(activeSportId);
    }
  }, [activeSportId, selectedActivities]);

  async function loadSquads(searchQuery = query) {
    setLoading(true);
    setError("");
    try {
      setSquads(await listCasualSquads(filterActivity || undefined, searchQuery, locale));
    } catch (reason) {
      if (reason instanceof SessionExpiredError) onSessionExpired();
      else setError(copy.casualSquadError);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadSquads("");
  }, [filterActivity, locale]);

  async function createSquad() {
    if (!activitySlug || !formatCode || name.trim().length < 3) {
      setError(copy.casualSquadError);
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await createCasualSquad({
        activitySlug,
        formatCode,
        name: name.trim(),
        description: description.trim(),
        maxMembers: capacity,
      });
      setName("");
      setDescription("");
      setNotice(copy.casualSquadCreated);
      await loadSquads("");
    } catch (reason) {
      if (reason instanceof SessionExpiredError) onSessionExpired();
      else setError(copy.casualSquadError);
    } finally {
      setBusy(false);
    }
  }

  async function runAction(squadId: string, action: () => Promise<unknown>) {
    setBusySquadId(squadId);
    setError("");
    setNotice("");
    try {
      await action();
      setNotice(copy.casualSquadUpdated);
      await loadSquads();
    } catch (reason) {
      if (reason instanceof SessionExpiredError) onSessionExpired();
      else setError(copy.casualSquadError);
    } finally {
      setBusySquadId("");
    }
  }

  function confirmCancel(squad: CasualSquad) {
    Alert.alert(copy.casualSquadCancel, copy.casualSquadCancelConfirmation, [
      { text: copy.cancel, style: "cancel" },
      {
        text: copy.casualSquadCancel,
        style: "destructive",
        onPress: () => void runAction(squad.id, () => cancelCasualSquad(squad.id)),
      },
    ]);
  }

  return (
    <View style={styles.screen}>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.top}>
          <Text style={styles.wordmark}>EKIPA</Text>
          <Pressable accessibilityRole="button" onPress={onClose}>
            <Text style={styles.close}>{copy.close}</Text>
          </Pressable>
        </View>
        <Text style={styles.title}>{copy.casualSquadsTitle}</Text>
        <Text style={styles.description}>{copy.casualSquadsDescription}</Text>
        <SportSelector
          activities={selectedActivities}
          selectedSportId={activeSportId}
          allLabel={copy.allActivities}
          onSelect={(sportId) => {
            setActiveSport(sportId);
            setFilterActivity(sportId === "all" ? "" : sportId);
            if (selectedActivities.some((activity) => activity.slug === sportId)) {
              setActivitySlug(sportId);
            }
          }}
        />

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>{copy.casualSquadCreate}</Text>
          {selectedActivities.length === 0 ? (
            <Text style={styles.details}>{copy.noAvailableActivities}</Text>
          ) : (
            <>
              <Text style={styles.label}>{copy.filterByActivity}</Text>
              <View style={styles.chips}>
                {selectedActivities.map((activity) => (
                  <Chip
                    key={activity.slug}
                    label={activity.name}
                    selected={activitySlug === activity.slug}
                    onPress={() => {
                      setActivitySlug(activity.slug);
                      setActiveSport(activity.slug);
                    }}
                  />
                ))}
              </View>
              <Text style={styles.label}>{copy.casualSquadFormat}</Text>
              <View style={styles.chips}>
                {formats.map((format) => (
                  <Chip
                    key={format.code}
                    label={format.name}
                    selected={formatCode === format.code}
                    onPress={() => setFormatCode(format.code)}
                  />
                ))}
              </View>
              <TextInput
                accessibilityLabel={copy.casualSquadName}
                maxLength={100}
                onChangeText={setName}
                placeholder={copy.casualSquadName}
                placeholderTextColor="#72796b"
                style={styles.input}
                value={name}
              />
              <TextInput
                accessibilityLabel={copy.casualSquadDescription}
                maxLength={500}
                multiline
                onChangeText={setDescription}
                placeholder={copy.casualSquadDescription}
                placeholderTextColor="#72796b"
                style={[styles.input, styles.multiline]}
                value={description}
              />
              <Text style={styles.label}>{copy.casualSquadCapacity}</Text>
              <View style={styles.chips}>
                {CAPACITIES.map((count) => (
                  <Chip
                    key={count}
                    label={String(count)}
                    selected={capacity === count}
                    onPress={() => setCapacity(count)}
                  />
                ))}
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ disabled: busy || name.trim().length < 3 || !formatCode }}
                disabled={busy || name.trim().length < 3 || !formatCode}
                onPress={() => void createSquad()}
                style={[
                  styles.primaryButton,
                  { backgroundColor: activeTheme.accent },
                  (busy || name.trim().length < 3) && styles.disabled,
                ]}
              >
                {busy ? <ActivityIndicator color="#080D16" /> : (
                  <Text style={styles.primaryButtonText}>{copy.casualSquadCreate}</Text>
                )}
              </Pressable>
            </>
          )}
        </View>

        <Text style={styles.sectionTitle}>{copy.casualSquadBrowse}</Text>
        <TextInput
          accessibilityLabel={copy.casualSquadSearch}
          maxLength={50}
          onChangeText={setQuery}
          onSubmitEditing={() => void loadSquads()}
          placeholder={copy.casualSquadSearch}
          placeholderTextColor="#72796b"
          returnKeyType="search"
          style={styles.input}
          value={query}
        />
        <Pressable
          accessibilityRole="button"
          disabled={loading}
          onPress={() => void loadSquads()}
          style={[styles.secondaryButton, loading && styles.disabled]}
        >
          <Text style={styles.secondaryButtonText}>{copy.searchButton}</Text>
        </Pressable>

        {error ? <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text> : null}
        {notice ? <Text accessibilityLiveRegion="polite" style={styles.notice}>{notice}</Text> : null}
        {loading ? (
          <ActivityIndicator color={activeTheme.accent} style={styles.loader} />
        ) : squads.length === 0 ? (
          <Text style={styles.empty}>{copy.casualSquadNoResults}</Text>
        ) : (
          <View style={styles.results}>
            {squads.map((squad) => (
              <View key={squad.id} style={styles.card}>
                <View style={styles.matchHeader}>
                  <Text style={styles.matchStatus}>
                    {squad.status === "OPEN" ? copy.casualSquadOpen : copy.casualSquadFull}
                  </Text>
                  <Text style={styles.details}>
                    {squad.memberCount}/{squad.maxMembers}
                  </Text>
                </View>
                <Text style={styles.matchTitle}>{squad.name}</Text>
                <Text style={styles.details}>
                  {activities.find((activity) => activity.slug === squad.activitySlug)?.name
                    ?? squad.activityName} · {squad.formatCode} · @{squad.ownerUsername}
                </Text>
                {squad.description ? <Text style={styles.details}>{squad.description}</Text> : null}
                {squad.viewerStatus === "OWNER" ? (
                  <ActionButton
                    label={copy.casualSquadCancel}
                    busy={busySquadId === squad.id}
                    destructive
                    onPress={() => confirmCancel(squad)}
                  />
                ) : squad.viewerStatus === "MEMBER" ? (
                  <ActionButton
                    label={copy.casualSquadLeave}
                    busy={busySquadId === squad.id}
                    destructive
                    onPress={() => void runAction(squad.id, () => leaveCasualSquad(squad.id))}
                  />
                ) : squad.status === "OPEN" ? (
                  <ActionButton
                    label={copy.casualSquadJoin}
                    busy={busySquadId === squad.id}
                    onPress={() => void runAction(squad.id, () => joinCasualSquad(squad.id))}
                  />
                ) : null}
              </View>
            ))}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

function Chip({ label, selected, onPress }: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  const { activeTheme } = useSportTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[
        styles.chip,
        selected && { backgroundColor: activeTheme.accent, borderColor: activeTheme.accent },
      ]}
    >
      <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{label}</Text>
    </Pressable>
  );
}

function ActionButton({ label, busy, onPress, destructive = false }: {
  label: string;
  busy: boolean;
  onPress: () => void;
  destructive?: boolean;
}) {
  return (
    <PrimaryButton
      label={label}
      onPress={onPress}
      loading={busy}
      destructive={destructive}
      style={styles.actionButton}
    />
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "transparent" },
  scroll: { flex: 1 },
  content: { width: "100%", maxWidth: 760, alignSelf: "center", padding: 20, paddingTop: 24, paddingBottom: 48 },
  top: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  wordmark: { color: "#FFFFFF", fontSize: 15, fontWeight: "900", letterSpacing: 4 },
  close: { color: "#A78BFA", fontSize: 14, fontWeight: "700", minHeight: 40, textAlignVertical: "center" },
  title: { color: "#FFFFFF", fontSize: 30, lineHeight: 36, fontWeight: "900", marginTop: 24 },
  description: { color: "#9CA3AF", fontSize: 14, lineHeight: 21, marginTop: 9, marginBottom: 10 },
  sectionTitle: { color: "#FFFFFF", fontSize: 18, fontWeight: "800", marginTop: 14 },
  card: { backgroundColor: "#141D29", borderColor: "#283445", borderWidth: 1, borderRadius: 18, padding: 16, marginTop: 12 },
  label: { color: "#9CA3AF", fontSize: 12, fontWeight: "700", marginTop: 14 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10 },
  chip: { minHeight: 40, justifyContent: "center", borderWidth: 1, borderColor: "#344153", borderRadius: 999, paddingHorizontal: 12, paddingVertical: 8 },
  chipText: { color: "#D1D5DB", fontSize: 12, fontWeight: "700" },
  chipTextSelected: { color: "#080D16" },
  input: { minHeight: 48, backgroundColor: "#141D29", color: "#FFFFFF", borderColor: "#344153", borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, marginTop: 12, fontSize: 15 },
  multiline: { minHeight: 76, textAlignVertical: "top" },
  primaryButton: { backgroundColor: "#A78BFA", borderRadius: 12, minHeight: 48, alignItems: "center", justifyContent: "center", marginTop: 16, paddingHorizontal: 14 },
  primaryButtonText: { color: "#080D16", fontSize: 14, fontWeight: "900" },
  secondaryButton: { backgroundColor: "#141D29", borderColor: "#344153", borderWidth: 1, borderRadius: 12, minHeight: 46, alignItems: "center", justifyContent: "center", marginTop: 12 },
  secondaryButtonText: { color: "#FFFFFF", fontWeight: "800" },
  disabled: { opacity: 0.55 },
  results: { gap: 8, marginTop: 4 },
  matchHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  matchStatus: { color: "#4ADE80", fontSize: 11, fontWeight: "900", textTransform: "uppercase" },
  matchTitle: { color: "#FFFFFF", fontSize: 17, fontWeight: "800", marginTop: 8 },
  details: { color: "#9CA3AF", fontSize: 13, lineHeight: 19, marginTop: 6 },
  actionButton: { marginTop: 12 },
  empty: { color: "#9CA3AF", marginTop: 16, lineHeight: 21 },
  error: { color: "#FCA5A5", marginTop: 14 },
  notice: { color: "#4ADE80", marginTop: 14 },
  loader: { marginTop: 24 },
});
