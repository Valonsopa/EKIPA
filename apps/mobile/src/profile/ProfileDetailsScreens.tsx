import { useCallback, useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { getCopy } from "@ekipa/i18n";
import { fetchMyProfileDetails, fetchProfileCompletion, updateMyProfileDetails, type ProfileCompletion, type ProfileDetails } from "../api";
import { activityName, useApp, type Route } from "../app/AppContext";
import { useBack } from "../app/navigation";
import { AppText, Banner, Button, ChipRow, ListRow, RowGroup, Screen, SectionHeader, TextField, useToast } from "../theme/ui";
import { color, radius, space } from "../theme/tokens";

const STYLES = ["CASUAL", "COMPETITIVE", "BOTH"] as const;
const FREQUENCIES = ["RARELY", "WEEKLY_1_2", "WEEKLY_3_4", "DAILY"] as const;
const DAYS = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"] as const;
const TIMES = ["MORNING", "AFTERNOON", "EVENING", "LATE"] as const;
const LANGUAGES = ["sq", "mk", "en"] as const;
const PRIVACY = ["PUBLIC", "FRIENDS", "PRIVATE"] as const;
const SKILLS = ["BEGINNER", "INTERMEDIATE", "ADVANCED"] as const;
const MAX_INTERESTS = 10;
const MAX_POSITIONS = 5;
const ITEM_MAX = 30;

/** "a, b ,, c" -> ["a", "b", "c"], trimmed, at most `max` items of at most 30 characters (the server's limits). */
export function splitList(text: string, max: number): string[] {
  return text
    .split(",")
    .map((item) => item.trim().slice(0, ITEM_MAX))
    .filter((item) => item.length > 0)
    .slice(0, max);
}

/** Empty -> null; a whole number 0..60 -> the number; anything else -> "invalid". */
export function parseYears(text: string): number | null | "invalid" {
  const trimmed = text.trim();
  if (trimmed === "") return null;
  if (!/^\d{1,2}$/.test(trimmed)) return "invalid";
  const years = Number(trimmed);
  return years > 60 ? "invalid" : years;
}

type SportText = { skillLevel: string | null; years: string; positions: string };
type Preference = ProfileDetails["activityPreferences"][number];

function sportTextFrom(prefs: Preference[]): Record<string, SportText> {
  const out: Record<string, SportText> = {};
  for (const p of prefs) {
    out[p.activitySlug] = {
      skillLevel: p.skillLevel ?? null,
      years: p.experienceYears === null || p.experienceYears === undefined ? "" : String(p.experienceYears),
      positions: (p.positions ?? []).join(", "),
    };
  }
  return out;
}

/** Where each incomplete item leads. */
const ITEM_ROUTE: Record<string, Route> = {
  displayName: { name: "profileEdit" },
  country: { name: "profileEdit" },
  city: { name: "profileEdit" },
  bio: { name: "profileEdit" },
  activities: { name: "profileSports" },
  languages: { name: "profileDetails" },
  playStyle: { name: "profileDetails" },
  schedule: { name: "profileDetails" },
  preferences: { name: "profileDetails" },
};

function toggle<T extends string>(list: readonly T[], value: T): T[] {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
}

/** Completion percentage and a row for every item, linking to the screen that finishes it. */
export function ProfileCompletionScreen() {
  const { locale, push } = useApp();
  const copy = getCopy(locale);
  const t = copy.profileUi.completion;
  const [completion, setCompletion] = useState<ProfileCompletion | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    fetchProfileCompletion()
      .then((value) => live && setCompletion(value))
      .catch(() => live && setError(copy.profileError));
    return () => {
      live = false;
    };
  }, [copy.profileError]);

  return (
    <Screen header={{ title: copy.nav.profileCompletion, back: useBack() }} bottom="safeArea" testID="profile-completion">
      <View style={styles.stack}>
        {error ? <Banner tone="error" locale={locale} message={error} onDismiss={() => setError(null)} /> : null}
        {completion ? (
          <>
            <AppText variant="headline">{t.title.replace("{percent}", String(completion.percent))}</AppText>
            <View
              accessible
              accessibilityRole="progressbar"
              accessibilityValue={{ min: 0, max: 100, now: completion.percent }}
              style={styles.track}
            >
              <View style={[styles.fill, { width: `${completion.percent}%` }]} />
            </View>
            <AppText color="textSecondary">{t.body}</AppText>
            <RowGroup>
              {completion.items.map((item) => (
                <ListRow
                  key={item.key}
                  title={t.items[item.key as keyof typeof t.items] ?? item.key}
                  subtitle={`${item.done ? "✓" : "+"} ${item.weight}%`}
                  onPress={() => push(ITEM_ROUTE[item.key] ?? { name: "profileEdit" })}
                  testID={`completion-${item.key}`}
                />
              ))}
            </RowGroup>
          </>
        ) : null}
      </View>
    </Screen>
  );
}

/** Languages, play style, frequency, schedule and who sees them. Saves with one button; failures roll back. */
export function ProfileDetailsScreen() {
  const { locale, back, me, activities } = useApp();
  const copy = getCopy(locale);
  const t = copy.profileUi.completion;
  const toast = useToast();
  const [saved, setSaved] = useState<ProfileDetails | null>(null);
  const [draft, setDraft] = useState<ProfileDetails | null>(null);
  const [interestsText, setInterestsText] = useState("");
  const [sportText, setSportText] = useState<Record<string, SportText>>({});
  const [yearsErrors, setYearsErrors] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const sports = me?.activitySlugs ?? [];

  const show = useCallback((value: ProfileDetails) => {
    setSaved(value);
    setDraft(value);
    setInterestsText(value.interests.join(", "));
    setSportText(sportTextFrom(value.activityPreferences));
  }, []);

  useEffect(() => {
    let live = true;
    fetchMyProfileDetails()
      .then((value) => {
        if (live) show(value);
      })
      .catch(() => live && setError(copy.profileError));
    return () => {
      live = false;
    };
  }, [copy.profileError, show]);

  const save = useCallback(async () => {
    if (!draft) return;
    const badYears = sports.filter((slug) => parseYears(sportText[slug]?.years ?? "") === "invalid");
    setYearsErrors(badYears);
    if (badYears.length > 0) return;
    const activityPreferences: Preference[] = [];
    for (const slug of sports) {
      const entry = sportText[slug];
      if (!entry) continue;
      const years = parseYears(entry.years);
      const positions = splitList(entry.positions, MAX_POSITIONS);
      if (entry.skillLevel === null && years === null && positions.length === 0) continue;
      activityPreferences.push({ activitySlug: slug, skillLevel: entry.skillLevel, experienceYears: years === "invalid" ? null : years, positions });
    }
    setBusy(true);
    setError(null);
    try {
      const next = await updateMyProfileDetails({
        languages: draft.languages,
        interests: splitList(interestsText, MAX_INTERESTS),
        playStyle: draft.playStyle ?? undefined,
        playFrequency: draft.playFrequency ?? undefined,
        trainingFrequency: draft.trainingFrequency ?? undefined,
        preferredDays: draft.preferredDays,
        preferredTimes: draft.preferredTimes,
        fieldPrivacy: { frequency: draft.fieldPrivacy.frequency, schedule: draft.fieldPrivacy.schedule },
        activityPreferences,
      });
      show(next);
      toast.show(t.saved);
      back();
    } catch {
      if (saved) show(saved); // roll back to what the server holds
      setError(copy.profileError);
    } finally {
      setBusy(false);
    }
  }, [draft, saved, sports, sportText, interestsText, show, toast, t.saved, back, copy.profileError]);

  const setSport = (slug: string, patch: Partial<SportText>) =>
    setSportText((current) => ({ ...current, [slug]: { ...{ skillLevel: null, years: "", positions: "" }, ...current[slug], ...patch } }));

  return (
    <Screen
      header={{ title: copy.nav.profileDetails, back: useBack() }}
      bottom="safeArea"
      footer={<Button label={copy.saveProfile} loading={busy} onPress={() => void save()} testID="profile-details-save" />}
      testID="profile-details"
    >
      <View style={styles.stack}>
        {error ? <Banner tone="error" locale={locale} message={error} onDismiss={() => setError(null)} /> : null}
        {draft ? (
          <>
            <AppText variant="label">{t.languagesLabel}</AppText>
            <ChipRow
              options={LANGUAGES.map((v) => ({ value: v, label: t.languageNames[v] }))}
              selected={draft.languages}
              onToggle={(v) => setDraft({ ...draft, languages: toggle(draft.languages, v) })}
              accessibilityLabel={t.languagesLabel}
              locale={locale}
              testID="details-languages"
            />
            <AppText variant="label">{t.styleLabel}</AppText>
            <ChipRow
              options={STYLES.map((v) => ({ value: v, label: t.styles[v] }))}
              selected={draft.playStyle}
              onToggle={(v) => setDraft({ ...draft, playStyle: v })}
              accessibilityLabel={t.styleLabel}
              locale={locale}
              testID="details-style"
            />
            <AppText variant="label">{t.frequencyLabel}</AppText>
            <ChipRow
              options={FREQUENCIES.map((v) => ({ value: v, label: t.frequencies[v] }))}
              selected={draft.playFrequency}
              onToggle={(v) => setDraft({ ...draft, playFrequency: v })}
              accessibilityLabel={t.frequencyLabel}
              locale={locale}
              testID="details-frequency"
            />
            <AppText variant="label">{t.trainingLabel}</AppText>
            <ChipRow
              options={FREQUENCIES.map((v) => ({ value: v, label: t.frequencies[v] }))}
              selected={draft.trainingFrequency}
              onToggle={(v) => setDraft({ ...draft, trainingFrequency: v })}
              accessibilityLabel={t.trainingLabel}
              locale={locale}
              testID="details-training"
            />
            <AppText variant="label">{t.daysLabel}</AppText>
            <ChipRow
              options={DAYS.map((v) => ({ value: v, label: t.days[v] }))}
              selected={draft.preferredDays}
              onToggle={(v) => setDraft({ ...draft, preferredDays: toggle(draft.preferredDays, v) })}
              accessibilityLabel={t.daysLabel}
              locale={locale}
              testID="details-days"
            />
            <AppText variant="label">{t.timesLabel}</AppText>
            <ChipRow
              options={TIMES.map((v) => ({ value: v, label: t.times[v] }))}
              selected={draft.preferredTimes}
              onToggle={(v) => setDraft({ ...draft, preferredTimes: toggle(draft.preferredTimes, v) })}
              accessibilityLabel={t.timesLabel}
              locale={locale}
              testID="details-times"
            />
            <AppText variant="label">{t.privacyLabel}</AppText>
            <ChipRow
              options={PRIVACY.map((v) => ({ value: v, label: t.privacy[v] }))}
              selected={draft.fieldPrivacy.schedule ?? "FRIENDS"}
              onToggle={(v) => setDraft({ ...draft, fieldPrivacy: { ...draft.fieldPrivacy, schedule: v, frequency: v } })}
              accessibilityLabel={t.privacyLabel}
              locale={locale}
              testID="details-privacy"
            />
            <TextField
              label={t.interestsLabel}
              locale={locale}
              optional
              helper={t.interestsHelper}
              value={interestsText}
              onChangeText={setInterestsText}
              maxLength={400}
              testID="details-interests"
            />
            <SectionHeader title={t.sportPrefsTitle} />
            {sports.length === 0 ? <AppText color="textSecondary">{t.sportPrefsEmpty}</AppText> : null}
            {sports.map((slug) => {
              const entry = sportText[slug] ?? { skillLevel: null, years: "", positions: "" };
              const name = activityName(activities, slug);
              return (
                <View key={slug} style={styles.sport} testID={`details-sport-${slug}`}>
                  <AppText variant="rowTitle">{name}</AppText>
                  <ChipRow
                    options={SKILLS.map((v) => ({ value: v, label: t.skills[v] }))}
                    selected={entry.skillLevel}
                    onToggle={(v) => setSport(slug, { skillLevel: entry.skillLevel === v ? null : v })}
                    accessibilityLabel={`${t.skillLabel}, ${name}`}
                    locale={locale}
                    testID={`details-skill-${slug}`}
                  />
                  <TextField
                    label={t.yearsLabel}
                    locale={locale}
                    optional
                    keyboardType="number-pad"
                    value={entry.years}
                    onChangeText={(years) => setSport(slug, { years })}
                    error={yearsErrors.includes(slug) ? t.invalidYears : undefined}
                    maxLength={2}
                    testID={`details-years-${slug}`}
                  />
                  <TextField
                    label={t.positionsLabel}
                    locale={locale}
                    optional
                    helper={t.positionsHelper}
                    value={entry.positions}
                    onChangeText={(positions) => setSport(slug, { positions })}
                    maxLength={160}
                    testID={`details-positions-${slug}`}
                  />
                </View>
              );
            })}
          </>
        ) : null}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space[3] },
  sport: { gap: space[2] },
  track: { height: 8, borderRadius: radius.full, backgroundColor: color.sunken, overflow: "hidden" },
  fill: { height: 8, backgroundColor: color.text },
});
