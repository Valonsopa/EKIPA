import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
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
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.top}>
          <Text style={styles.wordmark}>EKIPA</Text>
          <Pressable accessibilityRole="button" onPress={onClose}>
            <Text style={styles.close}>{copy.close}</Text>
          </Pressable>
        </View>
        <Text style={styles.title}>{copy.casualSquadsTitle}</Text>
        <Text style={styles.description}>{copy.casualSquadsDescription}</Text>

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
                    onPress={() => setActivitySlug(activity.slug)}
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
                style={[styles.primaryButton, (busy || name.trim().length < 3) && styles.disabled]}
              >
                {busy ? <ActivityIndicator color="#151a10" /> : (
                  <Text style={styles.primaryButtonText}>{copy.casualSquadCreate}</Text>
                )}
              </Pressable>
            </>
          )}
        </View>

        <Text style={styles.sectionTitle}>{copy.casualSquadBrowse}</Text>
        <Text style={styles.label}>{copy.filterByActivity}</Text>
        <View style={styles.chips}>
          <Chip
            label={copy.allActivities}
            selected={!filterActivity}
            onPress={() => setFilterActivity("")}
          />
          {selectedActivities.map((activity) => (
            <Chip
              key={activity.slug}
              label={activity.name}
              selected={filterActivity === activity.slug}
              onPress={() => setFilterActivity(activity.slug)}
            />
          ))}
        </View>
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
          <ActivityIndicator color="#c7f36b" style={styles.loader} />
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
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.chip, selected && styles.chipSelected]}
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
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: busy }}
      disabled={busy}
      onPress={onPress}
      style={[styles.actionButton, destructive && styles.destructiveButton, busy && styles.disabled]}
    >
      {busy ? <ActivityIndicator color="#f4f6ed" /> : (
        <Text style={styles.actionButtonText}>{label}</Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#11140f" },
  content: { padding: 20, paddingTop: 56, paddingBottom: 48 },
  top: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  wordmark: { color: "#c7f36b", fontSize: 15, fontWeight: "900", letterSpacing: 4 },
  close: { color: "#c7f36b", fontSize: 14, fontWeight: "700" },
  title: { color: "#f4f6ed", fontSize: 30, lineHeight: 36, fontWeight: "900", marginTop: 28 },
  description: { color: "#aeb4a3", fontSize: 14, lineHeight: 21, marginTop: 9, marginBottom: 18 },
  sectionTitle: { color: "#f4f6ed", fontSize: 18, fontWeight: "800", marginTop: 14 },
  card: { backgroundColor: "#1d211a", borderColor: "#2b3125", borderWidth: 1, borderRadius: 16, padding: 16, marginTop: 12 },
  label: { color: "#aeb4a3", fontSize: 12, fontWeight: "700", marginTop: 14 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10 },
  chip: { borderWidth: 1, borderColor: "#41483a", borderRadius: 999, paddingHorizontal: 12, paddingVertical: 8 },
  chipSelected: { backgroundColor: "#c7f36b", borderColor: "#c7f36b" },
  chipText: { color: "#d8ddcf", fontSize: 12, fontWeight: "700" },
  chipTextSelected: { color: "#151a10" },
  input: { backgroundColor: "#1d211a", color: "#f4f6ed", borderColor: "#41483a", borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, marginTop: 12, fontSize: 15 },
  multiline: { minHeight: 76, textAlignVertical: "top" },
  primaryButton: { backgroundColor: "#c7f36b", borderRadius: 12, minHeight: 48, alignItems: "center", justifyContent: "center", marginTop: 16, paddingHorizontal: 14 },
  primaryButtonText: { color: "#151a10", fontSize: 14, fontWeight: "900" },
  secondaryButton: { backgroundColor: "#24291f", borderColor: "#41483a", borderWidth: 1, borderRadius: 12, minHeight: 46, alignItems: "center", justifyContent: "center", marginTop: 12 },
  secondaryButtonText: { color: "#f4f6ed", fontWeight: "800" },
  disabled: { opacity: 0.55 },
  results: { gap: 8, marginTop: 4 },
  matchHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  matchStatus: { color: "#c7f36b", fontSize: 11, fontWeight: "900", textTransform: "uppercase" },
  matchTitle: { color: "#f4f6ed", fontSize: 17, fontWeight: "800", marginTop: 8 },
  details: { color: "#aeb4a3", fontSize: 13, lineHeight: 19, marginTop: 6 },
  actionButton: { backgroundColor: "#303727", borderRadius: 10, paddingHorizontal: 12, paddingVertical: 11, alignItems: "center", marginTop: 12 },
  destructiveButton: { backgroundColor: "#522d2c" },
  actionButtonText: { color: "#f4f6ed", fontSize: 13, fontWeight: "800" },
  empty: { color: "#aeb4a3", marginTop: 16, lineHeight: 21 },
  error: { color: "#ff9d8b", marginTop: 14 },
  notice: { color: "#c7f36b", marginTop: 14 },
  loader: { marginTop: 24 },
});
