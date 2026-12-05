import { useMemo, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import type { Locale } from "@ekipa/i18n";
import { localeTag } from "../../lib/time";
import { useReducedMotion } from "../motion";
import { color, control, elevation, gradient, iconSize, layout, radius, space, textColor } from "../tokens";
import { AppText } from "./AppText";
import { Button } from "./Button";
import { Icon } from "./Icon";

export type DateFieldProps = {
  label: string;
  /** `YYYY-MM-DD`, or empty when nothing is chosen. */
  value: string;
  onChange: (value: string) => void;
  locale: Locale;
  placeholder: string;
  helper?: string;
  error?: string;
  /** Texts of the dialog: its title, the close button and the three step names. */
  dialog: { title: string; close: string; month: string; day: string; year: string };
  /** The latest date that can be picked (default: today). Years and days that would be later are not offered. */
  maxDate?: Date;
  testID?: string;
};

const pad = (n: number) => String(n).padStart(2, "0");
export const toIso = (year: number, month: number, day: number) => `${year}-${pad(month + 1)}-${pad(day)}`;

function parseIso(value: string): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return match ? { year: +match[1], month: +match[2] - 1, day: +match[3] } : null;
}

/** Whether year-month-day is a real calendar date (no 31 April, no 29 February in a common year). */
function exists(year: number, month: number, day: number): boolean {
  const date = new Date(Date.UTC(year, month, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month && date.getUTCDate() === day;
}

function monthName(locale: Locale, month: number): string {
  return new Date(Date.UTC(2021, month, 1)).toLocaleDateString(localeTag(locale), { month: "long", timeZone: "UTC" });
}

function formatChosen(locale: Locale, value: string): string {
  const parts = parseIso(value);
  if (!parts) return "";
  return new Date(Date.UTC(parts.year, parts.month, parts.day)).toLocaleDateString(localeTag(locale), {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

type Step = "month" | "day" | "year";

/**
 * A date input for a birthday: a dialog that asks for the month (names), then the day, then the year. Only values
 * that make a real date, no later than `maxDate`, are offered, so an invalid date cannot be entered.
 */
export function DateField({ label, value, onChange, locale, placeholder, helper, error, dialog, maxDate, testID }: DateFieldProps) {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<Step>("month");
  const [month, setMonth] = useState<number | null>(null);
  const [day, setDay] = useState<number | null>(null);
  const { width } = useWindowDimensions();
  const reduced = useReducedMotion();
  const latest = useMemo(() => maxDate ?? new Date(), [maxDate]);
  const dialogWidth = Math.min(width - layout.dialogMargin * 2, layout.dialogMaxWidth);

  const yearsFor = (m: number, d: number): number[] =>
    Array.from({ length: 111 }, (_, i) => latest.getFullYear() - i).filter(
      (year) => exists(year, m, d) && new Date(Date.UTC(year, m, d)) <= new Date(Date.UTC(latest.getFullYear(), latest.getMonth(), latest.getDate())),
    );

  function openDialog() {
    setMonth(null);
    setDay(null);
    setStep("month");
    setOpen(true);
  }

  const id = (suffix: string) => (testID ? `${testID}-${suffix}` : undefined);
  const stepName = step === "month" ? dialog.month : step === "day" ? dialog.day : dialog.year;

  return (
    <View style={styles.wrapper}>
      <AppText variant="label">{label}</AppText>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={value ? `${label}: ${formatChosen(locale, value)}` : `${label}: ${placeholder}`}
        onPress={openDialog}
        style={[styles.field, error ? styles.fieldError : null]}
        testID={testID}
      >
        <AppText color={value ? "text" : "textTertiary"} style={styles.fieldText}>
          {value ? formatChosen(locale, value) : placeholder}
        </AppText>
        <Icon name="calendar" size={iconSize.button} color={textColor.textSecondary} />
      </Pressable>
      {error ? (
        <AppText variant="caption" color="error">
          {error}
        </AppText>
      ) : helper ? (
        <AppText variant="caption" color="textSecondary">
          {helper}
        </AppText>
      ) : null}
      <Modal visible={open} transparent animationType={reduced ? "none" : "fade"} onRequestClose={() => setOpen(false)} statusBarTranslucent>
        <View style={styles.center}>
          <Pressable style={[StyleSheet.absoluteFill, styles.scrim]} onPress={() => setOpen(false)} accessible={false} importantForAccessibility="no" />
          <View style={[styles.dialog, { width: dialogWidth }]} accessibilityViewIsModal>
            <AppText variant="headline" accessibilityRole="header">
              {dialog.title}
            </AppText>
            <View style={styles.crumbs}>
              <Crumb label={month === null ? dialog.month : monthName(locale, month)} active={step === "month"} done={month !== null} onPress={() => setStep("month")} testID={id("crumb-month")} />
              <Crumb label={day === null ? dialog.day : String(day)} active={step === "day"} done={day !== null} disabled={month === null} onPress={() => setStep("day")} testID={id("crumb-day")} />
              <Crumb label={dialog.year} active={step === "year"} done={false} disabled={month === null || day === null} onPress={() => setStep("year")} testID={id("crumb-year")} />
            </View>
            <AppText variant="label" color="textSecondary">
              {stepName}
            </AppText>
            {step === "month" ? (
              <View style={styles.grid}>
                {Array.from({ length: 12 }, (_, m) => (
                  <Choice
                    key={m}
                    label={monthName(locale, m)}
                    wide
                    selected={month === m}
                    onPress={() => {
                      if (m !== month) setDay(null);
                      setMonth(m);
                      setStep("day");
                    }}
                    testID={id(`month-${m + 1}`)}
                  />
                ))}
              </View>
            ) : null}
            {step === "day" && month !== null ? (
              <View style={styles.grid}>
                {Array.from({ length: new Date(Date.UTC(2024, month + 1, 0)).getUTCDate() }, (_, i) => i + 1).map((d) => (
                  <Choice
                    key={d}
                    label={String(d)}
                    selected={day === d}
                    onPress={() => {
                      setDay(d);
                      setStep("year");
                    }}
                    testID={id(`day-${d}`)}
                  />
                ))}
              </View>
            ) : null}
            {step === "year" && month !== null && day !== null ? (
              <ScrollView style={styles.years} contentContainerStyle={styles.grid}>
                {yearsFor(month, day).map((year) => (
                  <Choice
                    key={year}
                    label={String(year)}
                    wide
                    selected={false}
                    onPress={() => {
                      onChange(toIso(year, month, day));
                      setOpen(false);
                    }}
                    testID={id(`year-${year}`)}
                  />
                ))}
              </ScrollView>
            ) : null}
            <Button variant="secondary" label={dialog.close} onPress={() => setOpen(false)} />
          </View>
        </View>
      </Modal>
    </View>
  );
}

function Crumb({ label, active, done, disabled = false, onPress, testID }: { label: string; active: boolean; done: boolean; disabled?: boolean; onPress: () => void; testID?: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: active, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.crumb, active ? styles.crumbActive : null, disabled ? styles.crumbDisabled : null]}
      testID={testID}
    >
      <AppText variant="caption" color={done ? "text" : "textSecondary"} numberOfLines={1}>
        {label}
      </AppText>
    </Pressable>
  );
}

function Choice({ label, selected, wide = false, onPress, testID }: { label: string; selected: boolean; wide?: boolean; onPress: () => void; testID?: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => [styles.choice, wide ? styles.choiceWide : styles.choiceNarrow, selected ? styles.selected : null, pressed ? styles.pressed : null]}
      testID={testID}
    >
      <AppText color={selected ? "onBrand" : "text"}>{label}</AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrapper: { gap: space[2] },
  field: {
    minHeight: control.inputHeight,
    flexDirection: "row",
    alignItems: "center",
    gap: space[2],
    borderRadius: radius.sm,
    paddingHorizontal: space[4],
    backgroundColor: color.surface,
    borderWidth: control.borderWidth,
    borderColor: color.borderStrong,
  },
  fieldError: { borderColor: color.status.error.fg },
  fieldText: { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  scrim: { backgroundColor: color.scrim },
  dialog: { backgroundColor: color.surface, borderRadius: radius.md, padding: space[5], gap: space[3], ...elevation[2] },
  crumbs: { flexDirection: "row", gap: space[2] },
  crumb: { flex: 1, minHeight: 36, alignItems: "center", justifyContent: "center", borderRadius: radius.full, borderWidth: 1, borderColor: color.glassBorder, backgroundColor: color.glass, paddingHorizontal: space[2] },
  crumbActive: { borderColor: gradient.green[0] },
  crumbDisabled: { opacity: 0.45 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: space[2] },
  years: { maxHeight: 300 },
  choice: { minHeight: 44, alignItems: "center", justifyContent: "center", borderRadius: radius.sm, backgroundColor: color.sunken },
  choiceNarrow: { width: "13%", flexGrow: 1 },
  choiceWide: { width: "30%", flexGrow: 1 },
  selected: { backgroundColor: gradient.green[0] },
  pressed: { opacity: 0.7 },
});
