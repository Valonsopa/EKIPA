import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { getCopy, type Locale } from "@ekipa/i18n";
import {
  createTeamAvailability,
  listTeamAvailability,
  SessionExpiredError,
  updateTeamAvailability,
  type OfficialTeam,
  type TeamAvailability,
  type TeamAvailabilityMode,
} from "../api";
import { PrimaryButton, ThemedInput as TextInput } from "../theme/components";
import { AppCard, useSportTheme } from "../theme/sportTheme";

/** How long a new team availability stays visible. PROPOSED value; the server allows 15 minutes to 7 days. */
export const TEAM_AVAILABILITY_HOURS = 24;

type Props = {
  locale: Locale;
  /** Limits the list to one activity; undefined shows every activity. */
  activitySlug?: string;
  /** Teams the viewer can manage (owner or captain). */
  managedTeams: OfficialTeam[];
  onSessionExpired: () => void;
};

export function TeamAvailabilityPanel({ locale, activitySlug, managedTeams, onSessionExpired }: Props) {
  const copy = getCopy(locale);
  const { activeTheme } = useSportTheme();
  const [items, setItems] = useState<TeamAvailability[] | null>(null);
  const [mode, setMode] = useState<TeamAvailabilityMode>("TEAM_LFO");
  const [city, setCity] = useState("");
  const [message, setMessage] = useState("");
  const [busyTeamId, setBusyTeamId] = useState<string | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      setItems(await listTeamAvailability({ locale, activitySlug }));
      setError("");
    } catch (caught) {
      if (caught instanceof SessionExpiredError) return onSessionExpired();
      setError(copy.teamAvailabilityError);
    }
  }, [activitySlug, copy.teamAvailabilityError, locale, onSessionExpired]);

  useEffect(() => {
    void load();
  }, [load]);

  async function run(teamId: string, action: () => Promise<unknown>) {
    setBusyTeamId(teamId);
    try {
      await action();
      await load();
    } catch (caught) {
      if (caught instanceof SessionExpiredError) onSessionExpired();
      else setError(copy.teamAvailabilityError);
    } finally {
      setBusyTeamId(null);
    }
  }

  function markAvailable(team: OfficialTeam) {
    const expiresAt = new Date(Date.now() + TEAM_AVAILABILITY_HOURS * 3_600_000).toISOString();
    void run(team.id, () =>
      createTeamAvailability(team.id, {
        mode,
        city: city.trim() || undefined,
        message: message.trim() || undefined,
        expiresAt,
      }),
    );
  }

  function close(availability: TeamAvailability) {
    void run(availability.teamId, () => updateTeamAvailability(availability.id, { status: "CLOSED" }));
  }

  function modeLabel(value: TeamAvailabilityMode) {
    return value === "TEAM_LFO" ? copy.teamAvailabilityLfo : copy.teamAvailabilityLtp;
  }

  function until(value: string) {
    const time = new Date(value).toLocaleString(locale, {
      timeZone: "Europe/Skopje",
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
    return copy.teamAvailabilityUntil.replace("{time}", time);
  }

  return (
    <View style={styles.panel}>
      <Text style={styles.heading}>{copy.teamAvailabilityTitle}</Text>
      {error ? <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text> : null}

      {managedTeams.length > 0 ? (
        <AppCard style={styles.manage}>
          <Text style={styles.subheading}>{copy.teamAvailabilityManage}</Text>
          <View style={styles.row}>
            {(["TEAM_LFO", "TEAM_LTP"] as const).map((value) => (
              <Pressable
                key={value}
                accessibilityRole="radio"
                accessibilityState={{ selected: mode === value }}
                onPress={() => setMode(value)}
                style={[styles.chip, mode === value && { backgroundColor: activeTheme.accent, borderColor: activeTheme.accent }]}
              >
                <Text style={[styles.chipText, mode === value && styles.chipTextSelected]}>{modeLabel(value)}</Text>
              </Pressable>
            ))}
          </View>
          <TextInput value={city} onChangeText={setCity} placeholder={copy.teamAvailabilityCity} accessibilityLabel={copy.teamAvailabilityCity} />
          <TextInput value={message} onChangeText={setMessage} placeholder={copy.teamAvailabilityMessage} accessibilityLabel={copy.teamAvailabilityMessage} maxLength={280} />
          <Text style={styles.meta}>{copy.teamAvailabilityDuration}</Text>
          {managedTeams.map((team) => {
            const open = items?.find((item) => item.teamId === team.id);
            return (
              <View key={team.id} style={styles.manageRow}>
                <Text style={styles.teamName}>{team.name}</Text>
                <PrimaryButton
                  label={open ? copy.teamAvailabilityClose : copy.teamAvailabilityMark}
                  secondary={Boolean(open)}
                  loading={busyTeamId === team.id}
                  disabled={items === null || (busyTeamId !== null && busyTeamId !== team.id)}
                  onPress={() => (open ? close(open) : markAvailable(team))}
                />
              </View>
            );
          })}
        </AppCard>
      ) : null}

      {items === null ? (
        error ? null : <ActivityIndicator color={activeTheme.accent} />
      ) : items.length === 0 ? (
        <AppCard>
          <Text style={styles.meta}>{copy.teamAvailabilityEmpty}</Text>
        </AppCard>
      ) : (
        items.map((item) => (
          <AppCard key={item.id} style={styles.item}>
            <Text style={styles.teamName}>{item.teamName}</Text>
            <Text style={[styles.mode, { color: activeTheme.accent }]}>
              {item.activityName} · {modeLabel(item.mode)}
            </Text>
            <Text style={styles.meta}>
              @{item.ownerUsername} · {copy.teamAvailabilityMembers.replace("{count}", String(item.memberCount))}
            </Text>
            {item.city ? <Text style={styles.meta}>{item.city}</Text> : null}
            {item.message ? <Text style={styles.message}>{item.message}</Text> : null}
            <Text style={styles.meta}>{until(item.expiresAt)}</Text>
          </AppCard>
        ))
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { gap: 10 },
  heading: { color: "#FFFFFF", fontSize: 20, fontWeight: "800", marginTop: 8 },
  subheading: { color: "#FFFFFF", fontSize: 15, fontWeight: "800" },
  manage: { gap: 10 },
  manageRow: { gap: 6 },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { borderColor: "#344153", borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 8 },
  chipText: { color: "#D1D5DB", fontWeight: "700" },
  chipTextSelected: { color: "#080D16" },
  item: { gap: 4 },
  teamName: { color: "#FFFFFF", fontSize: 17, fontWeight: "700" },
  mode: { fontWeight: "700" },
  meta: { color: "#9CA3AF" },
  message: { color: "#E5E7EB" },
  error: { color: "#FCA5A5" },
});
