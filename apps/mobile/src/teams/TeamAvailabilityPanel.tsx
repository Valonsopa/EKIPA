import { useCallback, useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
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
import { CITY_IDS, CITY_SERVER_NAMES, cityName, displayCity, type CityId } from "../lib/cities";
import { formatDateTime } from "../lib/time";
import { activityName, useApp } from "../app/AppContext";
import { AppText, Button, ChipRow, EmptyState, InlineMessage, ListRow, LoadingState, SectionHeader, TextField, fill, plural, space } from "../theme";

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
  const { activities } = useApp();
  const copy = getCopy(locale);
  const [items, setItems] = useState<TeamAvailability[] | null>(null);
  const [mode, setMode] = useState<TeamAvailabilityMode>("TEAM_LFO");
  const [city, setCity] = useState<CityId | null>(null);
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
        city: city ? CITY_SERVER_NAMES[city] : undefined,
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
    return fill(copy.teamAvailabilityUntil, { time: formatDateTime(locale, value) });
  }

  return (
    <View style={styles.panel}>
      <SectionHeader title={copy.teamAvailabilityTitle} />
      {error ? <InlineMessage tone="error" message={error} /> : null}

      {managedTeams.length > 0 ? (
        <View style={styles.manage}>
          <AppText variant="bodyStrong">{copy.teamAvailabilityManage}</AppText>
          <ChipRow
            options={(["TEAM_LFO", "TEAM_LTP"] as const).map((value) => ({ value, label: modeLabel(value) }))}
            selected={mode}
            onToggle={setMode}
            accessibilityLabel={copy.teamAvailabilityManage}
            locale={locale}
            mode="wrap"
          />
          <ChipRow
            options={CITY_IDS.map((id) => ({ value: id, label: cityName(locale, id) }))}
            selected={city}
            onToggle={(value) => setCity((current) => (current === value ? null : value))}
            accessibilityLabel={copy.teamAvailabilityCity}
            locale={locale}
          />
          <TextField
            label={copy.teamAvailabilityMessage}
            locale={locale}
            optional
            value={message}
            onChangeText={setMessage}
            maxLength={280}
          />
          <AppText variant="caption" color="textSecondary">
            {copy.teamAvailabilityDuration}
          </AppText>
          {managedTeams.map((team) => {
            const open = items?.find((item) => item.teamId === team.id);
            return (
              <ListRow
                key={team.id}
                title={team.name}
                trailing={
                  <Button
                    size="sm"
                    fullWidth={false}
                    variant={open ? "secondary" : "primary"}
                    label={open ? copy.teamAvailabilityClose : copy.teamAvailabilityMark}
                    loading={busyTeamId === team.id}
                    onPress={() => {
                      if (items === null || (busyTeamId !== null && busyTeamId !== team.id)) return;
                      if (open) close(open);
                      else markAvailable(team);
                    }}
                  />
                }
              />
            );
          })}
        </View>
      ) : null}

      {items === null ? (
        error ? null : <LoadingState locale={locale} rows={2} />
      ) : items.length === 0 ? (
        <EmptyState title={copy.teamAvailabilityEmpty} />
      ) : (
        items.map((item) => (
          <ListRow
            key={item.id}
            title={item.teamName}
            subtitle={
              <View style={styles.lines}>
                <AppText variant="caption" color="textSecondary">
                  {`${activityName(activities, item.activitySlug, item.activityName)} · ${modeLabel(item.mode)}`}
                </AppText>
                <AppText variant="caption" color="textSecondary">
                  {`@${item.ownerUsername} · ${plural(locale, item.memberCount, { one: copy.teamAvailabilityMembersOne, other: copy.teamAvailabilityMembersOther }, {}, "count")}`}
                </AppText>
                {item.city ? (
                  <AppText variant="caption" color="textSecondary">
                    {displayCity(locale, item.city)}
                  </AppText>
                ) : null}
                {item.message ? <AppText>{item.message}</AppText> : null}
              </View>
            }
            meta={until(item.expiresAt)}
          />
        ))
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { gap: space[3] },
  manage: { gap: space[3] },
  lines: { gap: space[1] },
});
