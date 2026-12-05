import { useCallback, useEffect, useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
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
import { describeError } from "../i18n/errorMessages";
import {
  AppText,
  Banner,
  Button,
  ChipRow,
  ConfirmDialog,
  Crest,
  EmptyState,
  ErrorState,
  ListRow,
  LoadingState,
  RowGroup,
  Screen,
  SectionHeader,
  SportTag,
  StatusBadge,
  TextField,
  fill,
  space,
  useToast,
} from "../theme";

type Props = {
  locale: Locale;
  activities: Activity[];
  selectedActivitySlugs: string[];
  onClose: () => void;
  /** Screen-reader label of the back button, naming the real parent ("Back to Home"). Default: back to Teams. */
  backLabel?: string;
  onSessionExpired: () => void;
};

export const SQUAD_CAPACITIES = [3, 5, 7, 11] as const;
export const SQUAD_NAME_MIN = 3;
export const SQUAD_NAME_MAX = 100;
export const SQUAD_DESCRIPTION_MAX = 500;
const ALL = "all";

/** Casual squads: informal groups that play together. Browse, join or leave, and create one for a sport on my profile. */
export function CasualSquadScreen({ locale, activities, selectedActivitySlugs, onClose, backLabel, onSessionExpired }: Props) {
  const copy = getCopy(locale);
  const t = copy.squadUi;
  const toast = useToast();
  const selectedActivities = useMemo(
    () => activities.filter((activity) => selectedActivitySlugs.includes(activity.slug)),
    [activities, selectedActivitySlugs],
  );
  const [filterActivity, setFilterActivity] = useState<string>(ALL);
  const [activitySlug, setActivitySlug] = useState(selectedActivities[0]?.slug ?? "");
  const [formatCode, setFormatCode] = useState("");
  const [name, setName] = useState("");
  const [nameError, setNameError] = useState<string | undefined>(undefined);
  const [description, setDescription] = useState("");
  const [query, setQuery] = useState("");
  const [submittedQuery, setSubmittedQuery] = useState("");
  const [capacity, setCapacity] = useState<number>(5);
  const [squads, setSquads] = useState<CasualSquad[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [busySquadId, setBusySquadId] = useState("");
  const [cancelTarget, setCancelTarget] = useState<CasualSquad | null>(null);

  const createActivity = selectedActivities.find((activity) => activity.slug === activitySlug) ?? selectedActivities[0];
  const formats = useMemo(() => createActivity?.formats ?? [], [createActivity]);
  const chosenFormat = formats.some((format) => format.code === formatCode) ? formatCode : formats[0]?.code ?? "";

  const fail = useCallback(
    (reason: unknown, fallback: string, setter: (message: string) => void) => {
      if (reason instanceof SessionExpiredError) onSessionExpired();
      else setter(describeError(reason, copy, fallback).message);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [locale, onSessionExpired],
  );

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      setSquads(await listCasualSquads(filterActivity === ALL ? undefined : filterActivity, submittedQuery, locale));
    } catch (reason) {
      fail(reason, copy.casualSquadError, setLoadError);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fail, filterActivity, locale, submittedQuery]);

  useEffect(() => {
    setSquads(null);
    void load();
  }, [load]);

  async function createSquad() {
    if (name.trim().length < SQUAD_NAME_MIN) {
      setNameError(copy.teamsUi.nameShort);
      return;
    }
    if (!createActivity || !chosenFormat) return;
    setNameError(undefined);
    setBusy(true);
    setActionError(null);
    try {
      await createCasualSquad({
        activitySlug: createActivity.slug,
        formatCode: chosenFormat,
        name: name.trim(),
        description: description.trim(),
        maxMembers: capacity,
      });
      setName("");
      setDescription("");
      toast.show(copy.casualSquadCreated);
      await load();
    } catch (reason) {
      fail(reason, copy.casualSquadError, setActionError);
    } finally {
      setBusy(false);
    }
  }

  async function runAction(squad: CasualSquad, action: () => Promise<unknown>, success: string) {
    setBusySquadId(squad.id);
    setActionError(null);
    try {
      await action();
      toast.show(success);
      await load();
    } catch (reason) {
      fail(reason, copy.casualSquadError, setActionError);
    } finally {
      setBusySquadId("");
    }
  }

  function squadAction(squad: CasualSquad) {
    const loading = busySquadId === squad.id;
    if (squad.viewerStatus === "OWNER") {
      return <Button size="sm" variant="destructiveSecondary" fullWidth={false} label={copy.casualSquadCancel} accessibilityLabel={`${copy.casualSquadCancel}, ${squad.name}`} loading={loading} onPress={() => setCancelTarget(squad)} />;
    }
    if (squad.viewerStatus === "MEMBER") {
      return (
        <Button
          size="sm"
          variant="secondary"
          fullWidth={false}
          label={copy.casualSquadLeave}
          accessibilityLabel={`${copy.casualSquadLeave}, ${squad.name}`}
          loading={loading}
          onPress={() => void runAction(squad, () => leaveCasualSquad(squad.id), fill(t.left, { name: squad.name }))}
        />
      );
    }
    if (squad.status === "OPEN") {
      return (
        <Button
          size="sm"
          variant="secondary"
          fullWidth={false}
          label={copy.casualSquadJoin}
          accessibilityLabel={`${copy.casualSquadJoin}, ${squad.name}`}
          loading={loading}
          onPress={() => void runAction(squad, () => joinCasualSquad(squad.id), fill(t.joined, { name: squad.name }))}
        />
      );
    }
    return null;
  }

  const sportName = (slug: string, fallback: string) => activities.find((activity) => activity.slug === slug)?.name ?? fallback;

  return (
    <Screen
      header={{ title: copy.casualSquadsTitle, back: { onPress: onClose, accessibilityLabel: backLabel ?? fill(copy.ui.backTo, { parent: copy.ui.tabTeams }) } }}
      bottom="safeArea"
      keyboardAvoiding
      testID="squads"
    >
      <View style={styles.sections}>
        <AppText color="textSecondary">{copy.casualSquadsDescription}</AppText>
        {actionError ? <Banner tone="error" locale={locale} message={actionError} onDismiss={() => setActionError(null)} /> : null}

        <View style={styles.stack}>
          <SectionHeader title={copy.casualSquadBrowse} />
          <TextField
            label={copy.casualSquadSearch}
            locale={locale}
            optional
            value={query}
            onChangeText={setQuery}
            placeholder={t.searchPlaceholder}
            returnKeyType="search"
            maxLength={50}
            onSubmitEditing={() => setSubmittedQuery(query.trim())}
            onBlur={() => setSubmittedQuery(query.trim())}
            testID="squad-search"
          />
          {selectedActivities.length > 1 ? (
            <ChipRow
              options={[{ value: ALL, label: copy.allActivities }, ...selectedActivities.map((activity) => ({ value: activity.slug, label: activity.name }))]}
              selected={filterActivity}
              onToggle={(value) => setFilterActivity(value === filterActivity ? ALL : value)}
              accessibilityLabel={copy.filterByActivity}
              locale={locale}
              testID="squad-filter"
            />
          ) : null}
          {loadError ? (
            <ErrorState locale={locale} message={loadError} onRetry={() => void load()} />
          ) : squads === null ? (
            <LoadingState locale={locale} rows={3} />
          ) : squads.length === 0 ? (
            <EmptyState
              title={copy.casualSquadNoResults}
              icon="people"
              secondaryAction={
                filterActivity !== ALL || submittedQuery
                  ? {
                      label: copy.ui.clearFilters,
                      onPress: () => {
                        setFilterActivity(ALL);
                        setQuery("");
                        setSubmittedQuery("");
                      },
                    }
                  : undefined
              }
              testID="squads-empty"
            />
          ) : (
            <RowGroup>
              {squads.map((squad) => {
                const sport = { slug: squad.activitySlug, name: sportName(squad.activitySlug, squad.activityName) };
                const members = fill(copy.ui.teamPlayersOf, { n: squad.memberCount, max: squad.maxMembers });
                // One dense row: crest, name, sport · fill · owner, description, and at most one inline action.
                return (
                  <ListRow
                    key={squad.id}
                    testID={`squad-${squad.id}`}
                    title={squad.name}
                    leading={<Crest name={squad.name} sportSlug={squad.activitySlug} />}
                    subtitle={
                      <View style={styles.subtitle}>
                        <SportTag sport={sport} />
                        <AppText variant="caption" color="textSecondary" style={styles.shrink}>
                          {`${members} · @${squad.ownerUsername}`}
                        </AppText>
                      </View>
                    }
                    meta={squad.description || undefined}
                    trailing={squadAction(squad) ?? <StatusBadge status="full" locale={locale} label={copy.casualSquadFull} />}
                    accessibilityLabel={[squad.name, sport.name, members, squad.status === "OPEN" ? copy.casualSquadOpen : copy.casualSquadFull].join(", ")}
                  />
                );
              })}
            </RowGroup>
          )}
        </View>

        <View style={styles.stack}>
          <SectionHeader title={copy.casualSquadCreate} />
          {selectedActivities.length === 0 || !createActivity ? (
            <AppText color="textSecondary">{copy.noAvailableActivities}</AppText>
          ) : (
            <>
              {selectedActivities.length > 1 ? (
                <>
                  <AppText variant="label">{copy.tournamentUi.sportLabel}</AppText>
                  <ChipRow
                    options={selectedActivities.map((activity) => ({ value: activity.slug, label: activity.name }))}
                    selected={createActivity.slug}
                    onToggle={setActivitySlug}
                    accessibilityLabel={copy.tournamentUi.sportLabel}
                    locale={locale}
                  />
                </>
              ) : null}
              {formats.length > 0 ? (
                <>
                  <AppText variant="label">{copy.casualSquadFormat}</AppText>
                  <ChipRow
                    options={formats.map((format) => ({ value: format.code, label: format.name }))}
                    selected={chosenFormat}
                    onToggle={setFormatCode}
                    accessibilityLabel={copy.casualSquadFormat}
                    locale={locale}
                  />
                </>
              ) : null}
              <TextField
                label={copy.casualSquadName}
                locale={locale}
                value={name}
                onChangeText={(value) => {
                  setName(value);
                  if (nameError) setNameError(undefined);
                }}
                helper={t.nameHelper}
                error={nameError}
                maxLength={SQUAD_NAME_MAX}
                testID="squad-name"
              />
              <TextField
                label={copy.casualSquadDescription}
                locale={locale}
                optional
                value={description}
                onChangeText={setDescription}
                helper={t.descriptionHelper}
                maxLength={SQUAD_DESCRIPTION_MAX}
                showCounter="always"
                multiline
                testID="squad-description"
              />
              <AppText variant="label">{copy.casualSquadCapacity}</AppText>
              <ChipRow
                options={SQUAD_CAPACITIES.map((count) => ({ value: String(count), label: String(count) }))}
                selected={String(capacity)}
                onToggle={(value) => setCapacity(Number(value))}
                accessibilityLabel={copy.casualSquadCapacity}
                locale={locale}
              />
              <Button label={copy.casualSquadCreate} loading={busy} onPress={() => void createSquad()} testID="squad-create" />
            </>
          )}
        </View>
      </View>

      <ConfirmDialog
        visible={cancelTarget !== null}
        title={fill(copy.casualSquadCancelConfirmation, { name: cancelTarget?.name ?? "" })}
        body={t.cancelBody}
        confirmLabel={copy.casualSquadCancel}
        cancelLabel={t.keep}
        destructive
        loading={cancelTarget !== null && busySquadId === cancelTarget.id}
        onCancel={() => setCancelTarget(null)}
        onConfirm={() => {
          const target = cancelTarget;
          setCancelTarget(null);
          if (target) void runAction(target, () => cancelCasualSquad(target.id), t.cancelled);
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  sections: { gap: space[6], paddingTop: space[2] },
  stack: { gap: space[3] },
  subtitle: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: space[2] },
  shrink: { flexShrink: 1 },
});
