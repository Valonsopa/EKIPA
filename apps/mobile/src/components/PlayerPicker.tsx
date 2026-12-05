import { useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { getCopy, type Locale } from "@ekipa/i18n";
import { searchPlayers, SessionExpiredError, type PublicPlayer } from "../api";
import { describeError } from "../i18n/errorMessages";
import { displayCity } from "../lib/cities";
import { AppText, Button, InlineMessage, PlayerRow, TextField, fill, space } from "../theme";

const QUERY_MIN = 2;
const DEBOUNCE_MS = 300;
const MAX_RESULTS = 8;

type Props = {
  locale: Locale;
  /** Limits results to players with this sport on their profile. */
  activitySlug?: string;
  /** Label of the per-row button ("Invite", "Assign"). */
  actionLabel: string;
  onPick: (player: PublicPlayer) => Promise<void> | void;
  /** Hides players who are already in (members, invited). */
  excludeIds?: readonly string[];
  label?: string;
  onSessionExpired: () => void;
  testID?: string;
};

/**
 * Find a player by name or @username and act on them (invite, assign as referee). Never asks for a raw user ID.
 */
export function PlayerPicker({ locale, activitySlug, actionLabel, onPick, excludeIds = [], label, onSessionExpired, testID }: Props) {
  const copy = getCopy(locale);
  const t = copy.teamsUi;
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<PublicPlayer[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const request = useRef(0);

  useEffect(() => {
    const trimmed = query.trim().replace(/^@/, "");
    if (trimmed.length < QUERY_MIN) {
      setResults(null);
      return undefined;
    }
    const id = ++request.current;
    const timer = setTimeout(() => {
      searchPlayers(trimmed, activitySlug)
        .then((found) => {
          if (id === request.current) {
            setError(null);
            setResults(found);
          }
        })
        .catch((reason: unknown) => {
          if (id !== request.current) return;
          if (reason instanceof SessionExpiredError) onSessionExpired();
          else setError(describeError(reason, copy, t.pickerError).message);
        });
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activitySlug, query]);

  async function pick(player: PublicPlayer) {
    setBusyId(player.id);
    try {
      await onPick(player);
    } finally {
      setBusyId(null);
    }
  }

  const visible = (results ?? []).filter((player) => !excludeIds.includes(player.id)).slice(0, MAX_RESULTS);

  return (
    <View style={styles.wrap} testID={testID}>
      <TextField
        label={label ?? t.pickerLabel}
        locale={locale}
        value={query}
        onChangeText={setQuery}
        placeholder={t.pickerPlaceholder}
        helper={t.pickerHelper}
        autoCapitalize="none"
        autoCorrect={false}
        maxLength={50}
        showCounter="never"
        testID={testID ? `${testID}-query` : undefined}
      />
      {error ? <InlineMessage tone="error" message={error} /> : null}
      {results !== null && visible.length === 0 && !error ? (
        <AppText color="textSecondary">{fill(t.pickerNoResults, { q: query.trim() })}</AppText>
      ) : null}
      {visible.map((player) => (
        <PlayerRow
          key={player.id}
          locale={locale}
          displayName={player.displayName}
          username={player.username}
          city={player.city ? displayCity(locale, player.city) : undefined}
          trailing={
            <Button
              variant="secondary"
              size="sm"
              fullWidth={false}
              label={actionLabel}
              accessibilityLabel={`${actionLabel}, ${player.displayName}`}
              loading={busyId === player.id}
              onPress={() => void pick(player)}
              testID={testID ? `${testID}-pick-${player.id}` : undefined}
            />
          }
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({ wrap: { gap: space[2] } });
