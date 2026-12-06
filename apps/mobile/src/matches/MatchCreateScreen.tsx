import { useEffect, useMemo, useState, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { getCopy, type Locale } from "@ekipa/i18n";
import { ApiError, createMatch, SessionExpiredError } from "../api";
import { activityName, useApp } from "../app/AppContext";
import { useBack } from "../app/navigation";
import { describeError } from "../i18n/errorMessages";
import { CITY_IDS, CITY_SERVER_NAMES, cityIdOf, cityName, type CityId } from "../lib/cities";
import { addDays, atTime, dayKey, formatShortDate, formatTime, zonedParts, type DayKey } from "../lib/time";
import { capacityForFormat, formatsFor } from "./matchFormat";
import { CatalogCityPicker } from "../components/CatalogCityPicker";

const OTHER_CITY = "OTHER";
import {
  AppText,
  Banner,
  Button,
  ChipRow,
  Screen,
  SegmentedControl,
  TextField,
  fill,
  space,
  useToast,
} from "../theme";

export const TITLE_MIN = 3;
export const TITLE_MAX = 120;
export const PLACE_MAX = 120;
export const DESCRIPTION_MAX = 500;
export const CAPACITY_MIN = 2;
export const CAPACITY_MAX = 64;
export const MAX_DAYS_AHEAD = 30;
export const MIN_LEAD_MINUTES = 15;
export const DEFAULT_CAPACITY = 10;
const DURATIONS = ["60", "90", "120"] as const;
const MINUTES = ["00", "15", "30", "45"] as const;
const HOURS = Array.from({ length: 24 }, (_, hour) => String(hour).padStart(2, "0"));

export type MatchForm = {
  title: string;
  sport: string | null;
  format: string | null;
  capacity: string;
  day: DayKey;
  hour: number;
  minute: number;
  durationMinutes: number;
  city: CityId | null;
  /** A catalog city beyond the pilot cities (T11); used when `city` is null. `serverName` is the English name. */
  otherCity?: { id: string; name: string; serverName: string } | null;
  place: string;
  description: string;
};

export type MatchFormField = "title" | "sport" | "capacity" | "start" | "city" | "place" | "description";
export type MatchFormErrors = Partial<Record<MatchFormField, string>>;

export function matchStart(form: Pick<MatchForm, "day" | "hour" | "minute">): Date {
  return atTime(form.day, form.hour, form.minute);
}

/** Client-side rules, the same as the server's (title 3–120, 2–64 players, start 15 min to 30 days ahead). */
export function validateMatchForm(form: MatchForm, locale: Locale, now: Date = new Date()): MatchFormErrors {
  const copy = getCopy(locale);
  const t = copy.matchUi;
  const errors: MatchFormErrors = {};
  const title = form.title.trim();
  if (title.length < TITLE_MIN) errors.title = t.titleShort;
  else if (title.length > TITLE_MAX) errors.title = copy.errors.fieldTooLong;
  if (!form.sport) errors.sport = t.sportRequired;
  const capacity = Number(form.capacity);
  if (!Number.isInteger(capacity) || capacity < CAPACITY_MIN || capacity > CAPACITY_MAX) errors.capacity = t.capacityHelper;
  const start = matchStart(form).getTime();
  if (start < now.getTime() + MIN_LEAD_MINUTES * 60_000) errors.start = copy.errors.matchStartTooSoon;
  else if (start > now.getTime() + MAX_DAYS_AHEAD * 24 * 60 * 60_000) errors.start = copy.errors.matchStartTooFar;
  if (!form.city && !form.otherCity) errors.city = t.cityRequired;
  if (form.place.trim().length > PLACE_MAX) errors.place = copy.errors.fieldTooLong;
  if (form.description.trim().length > DESCRIPTION_MAX) errors.description = copy.errors.fieldTooLong;
  return errors;
}

/** Default start: at least an hour from now, on the next quarter hour. */
export function defaultStart(now: Date): { day: DayKey; hour: number; minute: number } {
  const target = new Date(now.getTime() + 60 * 60_000);
  const parts = zonedParts(target);
  let minute = Math.ceil(parts.minute / 15) * 15;
  let hour = parts.hour;
  let day = dayKey(target);
  if (minute === 60) {
    minute = 0;
    hour += 1;
  }
  if (hour === 24) {
    hour = 0;
    day = addDays(day, 1);
  }
  return { day, hour, minute };
}

const SERVER_FIELDS: Record<string, MatchFormField> = {
  title: "title",
  activitySlug: "sport",
  maxPlayers: "capacity",
  startAt: "start",
  endAt: "start",
  city: "city",
  place: "place",
  description: "description",
};

const CODE_FIELDS: Record<string, MatchFormField> = {
  MATCH_START_TOO_SOON: "start",
  MATCH_START_TOO_FAR: "start",
  MATCH_TIME_INVALID: "start",
  MATCH_TIME_CONFLICT: "start",
  ACTIVITY_NOT_ON_PROFILE: "sport",
};

/** Create a match (spec: visible labels, format-derived capacity, date and 15-minute time without a native picker). */
export function MatchCreateScreen({ venue, now: fixedNow }: { venue?: { id: string; name: string; city: string }; now?: Date }) {
  const { locale, activities, me, city: homeCity, push, back, onSessionExpired } = useApp();
  const copy = getCopy(locale);
  const t = copy.matchUi;
  const toast = useToast();
  const backAction = useBack();
  const now = useMemo(() => fixedNow ?? new Date(), [fixedNow]);
  const sports = me?.activitySlugs ?? [];
  const initialSport = sports[0] ?? null;
  const initialFormat = initialSport ? formatsFor(initialSport)[0] ?? null : null;
  const start = defaultStart(now);
  const [form, setForm] = useState<MatchForm>({
    title: "",
    sport: initialSport,
    format: initialFormat,
    capacity: String((initialFormat && capacityForFormat(initialFormat)) ?? DEFAULT_CAPACITY),
    day: start.day,
    hour: start.hour,
    minute: start.minute,
    durationMinutes: 90,
    city: cityIdOf(venue?.city) ?? homeCity,
    place: venue?.name ?? "",
    description: "",
  });
  const [errors, setErrors] = useState<MatchFormErrors>({});
  const [otherOpen, setOtherOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [showMoreDays, setShowMoreDays] = useState(false);
  const [busy, setBusy] = useState(false);

  const today = dayKey(now);
  const tomorrow = addDays(today, 1);
  const dayChoice = form.day === today ? "today" : form.day === tomorrow ? "tomorrow" : "other";

  // An error clears as soon as its field is corrected (not at the next submit); fields that are still wrong keep theirs.
  useEffect(() => {
    setFormError(null);
    setErrors((current) => {
      const shown = Object.keys(current) as MatchFormField[];
      if (shown.length === 0) return current;
      const still = validateMatchForm(form, locale, fixedNow ?? new Date());
      const next: MatchFormErrors = {};
      for (const field of shown) if (still[field]) next[field] = current[field];
      return shown.every((field) => next[field] === current[field]) && Object.keys(next).length === shown.length ? current : next;
    });
    // Only a change to the form re-checks; a new error from the server stays until the form changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form]);

  function update<K extends keyof MatchForm>(key: K, value: MatchForm[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function chooseSport(slug: string) {
    const format = formatsFor(slug)[0] ?? null;
    setForm((current) => ({
      ...current,
      sport: slug,
      format,
      capacity: String((format && capacityForFormat(format)) ?? current.capacity),
    }));
  }

  function chooseFormat(format: string) {
    setForm((current) => ({ ...current, format, capacity: String(capacityForFormat(format) ?? current.capacity) }));
  }

  async function submit() {
    const found = validateMatchForm(form, locale, fixedNow ?? new Date());
    setErrors(found);
    setFormError(null);
    if (Object.keys(found).length > 0 || !form.sport || (!form.city && !form.otherCity)) return;
    setBusy(true);
    try {
      const startAt = matchStart(form);
      const created = await createMatch({
        activitySlug: form.sport,
        title: form.title.trim(),
        description: form.description.trim() || undefined,
        startAt: startAt.toISOString(),
        endAt: new Date(startAt.getTime() + form.durationMinutes * 60_000).toISOString(),
        maxPlayers: Number(form.capacity),
        city: form.city ? CITY_SERVER_NAMES[form.city] : form.otherCity?.serverName,
        place: form.place.trim() || undefined,
        venueId: venue && form.place.trim() === venue.name ? venue.id : undefined,
        format: form.format ?? undefined,
      });
      toast.show(t.created);
      back();
      push({ name: "matchDetail", matchId: created.id });
    } catch (reason) {
      if (reason instanceof SessionExpiredError) {
        onSessionExpired();
        return;
      }
      const described = describeError(reason, copy, t.createFailed);
      const next: MatchFormErrors = {};
      for (const [field, message] of Object.entries(described.fieldErrors)) {
        const target = SERVER_FIELDS[field];
        if (target) next[target] = message;
      }
      const codeField = reason instanceof ApiError && reason.code ? CODE_FIELDS[reason.code] : undefined;
      if (codeField) next[codeField] = described.message;
      setErrors(next);
      if (!codeField) setFormError(described.message);
    } finally {
      setBusy(false);
    }
  }

  const otherDays = Array.from({ length: MAX_DAYS_AHEAD - 1 }, (_, index) => addDays(today, index + 2));
  const formats = form.sport ? formatsFor(form.sport) : [];
  const startDate = matchStart(form);

  return (
    <Screen
      header={{ title: copy.nav.matchCreate, back: backAction }}
      bottom="safeArea"
      keyboardAvoiding
      footer={<Button label={t.submit} onPress={submit} loading={busy} loadingLabel={t.creating} testID="match-create-submit" />}
      testID="match-create"
    >
      <View style={styles.form}>
        {formError ? <Banner tone="error" locale={locale} message={formError} testID="match-create-error" /> : null}
        {sports.length === 0 ? (
          <Banner
            tone="info"
            locale={locale}
            title={t.noSportsTitle}
            message={t.noSportsBody}
            action={{ label: t.addSport, onPress: () => push({ name: "profileSports" }) }}
            testID="match-create-no-sports"
          />
        ) : null}

        <TextField
          label={t.titleLabel}
          locale={locale}
          value={form.title}
          onChangeText={(value) => update("title", value)}
          placeholder={t.titlePlaceholder}
          helper={t.titleHelper}
          maxLength={TITLE_MAX}
          error={errors.title}
          testID="match-title"
        />

        {sports.length > 0 ? (
          <Field label={t.sportLabel} error={errors.sport}>
            <ChipRow
              options={sports.map((slug) => ({ value: slug, label: activityName(activities, slug) }))}
              selected={form.sport ?? ""}
              onToggle={chooseSport}
              accessibilityLabel={t.sportLabel}
              locale={locale}
              testID="match-sport"
            />
          </Field>
        ) : null}

        {formats.length > 0 ? (
          <Field label={t.formatLabel} helper={t.formatHelper}>
            <ChipRow
              options={formats.map((value) => ({ value, label: value }))}
              selected={form.format ?? ""}
              onToggle={chooseFormat}
              accessibilityLabel={t.formatLabel}
              locale={locale}
              testID="match-format"
            />
          </Field>
        ) : null}

        <TextField
          label={t.capacityLabel}
          locale={locale}
          value={form.capacity}
          onChangeText={(value) => update("capacity", value.replace(/[^0-9]/g, ""))}
          keyboardType="number-pad"
          maxLength={2}
          showCounter="never"
          helper={t.capacityHelper}
          error={errors.capacity}
          testID="match-capacity"
        />

        <Field label={t.dateLabel} helper={t.dateHelper} error={errors.start}>
          <ChipRow
            options={[
              { value: "today", label: copy.ui.today },
              { value: "tomorrow", label: copy.ui.tomorrow },
              { value: "other", label: dayChoice === "other" ? formatShortDate(locale, atTime(form.day, 12, 0)) : t.pickDate },
            ]}
            selected={dayChoice}
            onToggle={(value) => {
              if (value === "today") update("day", today);
              else if (value === "tomorrow") update("day", tomorrow);
              else setShowMoreDays(true);
            }}
            accessibilityLabel={t.dateLabel}
            locale={locale}
            mode="wrap"
            testID="match-day"
          />
          {showMoreDays ? (
            <ChipRow
              options={otherDays.map((key) => ({ value: key, label: formatShortDate(locale, atTime(key, 12, 0)) }))}
              selected={form.day}
              onToggle={(value) => update("day", value)}
              accessibilityLabel={t.otherDays}
              locale={locale}
              mode="scroll"
              testID="match-other-days"
            />
          ) : null}
        </Field>

        <Field label={t.hourLabel}>
          <ChipRow
            options={HOURS.map((value) => ({ value, label: value }))}
            selected={String(form.hour).padStart(2, "0")}
            onToggle={(value) => update("hour", Number(value))}
            accessibilityLabel={t.hourLabel}
            locale={locale}
            mode="scroll"
            testID="match-hour"
          />
        </Field>
        <Field label={t.minuteLabel}>
          <SegmentedControl
            segments={MINUTES.map((value) => ({ value, label: `:${value}` }))}
            value={String(form.minute).padStart(2, "0") as (typeof MINUTES)[number]}
            onChange={(value) => update("minute", Number(value))}
            accessibilityLabel={t.minuteLabel}
            testID="match-minute"
          />
          <AppText variant="caption" color="textSecondary" testID="match-start-summary">
            {fill(t.startSummary, { day: formatShortDate(locale, startDate), time: formatTime(locale, startDate) })}
          </AppText>
        </Field>

        <Field label={t.durationLabel}>
          <SegmentedControl
            segments={DURATIONS.map((value) => ({ value, label: fill(t.durationMinutes, { n: value }) }))}
            value={String(form.durationMinutes) as (typeof DURATIONS)[number]}
            onChange={(value) => update("durationMinutes", Number(value))}
            accessibilityLabel={t.durationLabel}
          />
        </Field>

        <Field label={t.cityLabel} error={errors.city}>
          <ChipRow<CityId | typeof OTHER_CITY>
            options={[
              ...CITY_IDS.map((id) => ({ value: id, label: cityName(locale, id) })),
              { value: OTHER_CITY, label: form.otherCity ? form.otherCity.name : t.otherCity },
            ]}
            selected={form.city ?? (form.otherCity || otherOpen ? OTHER_CITY : null)}
            onToggle={(value) => {
              if (value === OTHER_CITY) {
                setOtherOpen(true);
                setForm((current) => ({ ...current, city: null }));
              } else {
                setOtherOpen(false);
                setForm((current) => ({ ...current, city: value, otherCity: null }));
              }
            }}
            accessibilityLabel={t.cityLabel}
            locale={locale}
            testID="match-city"
          />
          {otherOpen ? (
            <CatalogCityPicker
              locale={locale}
              selected={form.otherCity?.id ?? null}
              onPick={(picked) =>
                setForm((current) => ({ ...current, city: null, otherCity: { id: picked.id, name: picked.name, serverName: picked.nameEn } }))
              }
              testID="match-other-city"
            />
          ) : null}
        </Field>

        <TextField
          label={t.placeLabel}
          locale={locale}
          optional
          value={form.place}
          onChangeText={(value) => update("place", value)}
          placeholder={t.placePlaceholder}
          helper={t.placeHelper}
          maxLength={PLACE_MAX}
          error={errors.place}
          testID="match-place"
        />
        <TextField
          label={t.descriptionLabel}
          locale={locale}
          optional
          multiline
          value={form.description}
          onChangeText={(value) => update("description", value)}
          helper={t.descriptionHelper}
          maxLength={DESCRIPTION_MAX}
          showCounter="always"
          error={errors.description}
          testID="match-description"
        />
      </View>
    </Screen>
  );
}

/** A labelled group for controls that are not text fields (chips, segments). */
export function Field({ label, helper, error, children }: { label: string; helper?: string; error?: string; children: ReactNode }) {
  return (
    <View style={styles.field}>
      <AppText variant="label">{label}</AppText>
      {children}
      {error ? (
        <AppText variant="caption" color="error">
          {error}
        </AppText>
      ) : helper ? (
        <AppText variant="caption" color="textSecondary">
          {helper}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: space[5], paddingTop: space[2] },
  field: { gap: space[2] },
});
