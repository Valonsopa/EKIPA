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
  /** Texts of the calendar dialog. */
  dialog: { title: string; close: string; previousMonth: string; nextMonth: string; chooseYear: string };
  /** The latest date that can be picked (default: today). */
  maxDate?: Date;
  testID?: string;
};

const pad = (n: number) => String(n).padStart(2, "0");
export const toIso = (year: number, month: number, day: number) => `${year}-${pad(month + 1)}-${pad(day)}`;

function parseIso(value: string): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return match ? { year: +match[1], month: +match[2] - 1, day: +match[3] } : null;
}

function monthName(locale: Locale, month: number): string {
  return new Date(Date.UTC(2021, month, 1)).toLocaleDateString(localeTag(locale), { month: "long", timeZone: "UTC" });
}

/** Monday-first short weekday names (2021-03-01 was a Monday). */
function weekdayNames(locale: Locale): string[] {
  return Array.from({ length: 7 }, (_, index) =>
    new Date(Date.UTC(2021, 2, 1 + index)).toLocaleDateString(localeTag(locale), { weekday: "short", timeZone: "UTC" }),
  );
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

/** A date input that opens a calendar. Tap the month and year to jump to another year (birthdays are far back). */
export function DateField({ label, value, onChange, locale, placeholder, helper, error, dialog, maxDate, testID }: DateFieldProps) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"days" | "years">("days");
  const today = useMemo(() => maxDate ?? new Date(), [maxDate]);
  const chosen = parseIso(value);
  const start = chosen ?? { year: today.getFullYear() - 25, month: 0, day: 1 };
  const [view, setView] = useState({ year: start.year, month: start.month });
  const { width } = useWindowDimensions();
  const reduced = useReducedMotion();
  const dialogWidth = Math.min(width - layout.dialogMargin * 2, layout.dialogMaxWidth);
  const cell = Math.floor((dialogWidth - space[5] * 2) / 7);

  const first = new Date(Date.UTC(view.year, view.month, 1));
  const offset = (first.getUTCDay() + 6) % 7;
  const days = new Date(Date.UTC(view.year, view.month + 1, 0)).getUTCDate();
  const cells: Array<number | null> = [...Array.from({ length: offset }, () => null), ...Array.from({ length: days }, (_, i) => i + 1)];
  const isFuture = (day: number) => new Date(Date.UTC(view.year, view.month, day)) > new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()));
  const years = Array.from({ length: 111 }, (_, i) => today.getFullYear() - i);

  function openDialog() {
    setView({ year: start.year, month: start.month });
    setMode("days");
    setOpen(true);
  }
  function step(delta: number) {
    const next = new Date(Date.UTC(view.year, view.month + delta, 1));
    setView({ year: next.getUTCFullYear(), month: next.getUTCMonth() });
  }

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
            <View style={styles.monthRow}>
              <Pressable accessibilityRole="button" accessibilityLabel={dialog.previousMonth} onPress={() => step(-1)} style={styles.arrow} hitSlop={8} testID={testID ? `${testID}-prev` : undefined}>
                <Icon name="back" size={iconSize.button} color={textColor.text} />
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel={dialog.chooseYear} onPress={() => setMode(mode === "days" ? "years" : "days")} style={styles.monthTitle} testID={testID ? `${testID}-year` : undefined}>
                <AppText variant="rowTitle">{`${monthName(locale, view.month)} ${view.year}`}</AppText>
                <Icon name="dropdown" size={iconSize.inline} color={textColor.textSecondary} />
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel={dialog.nextMonth} onPress={() => step(1)} style={styles.arrow} hitSlop={8} testID={testID ? `${testID}-next` : undefined}>
                <Icon name="disclosure" size={iconSize.button} color={textColor.text} />
              </Pressable>
            </View>
            {mode === "years" ? (
              <ScrollView style={styles.years} contentContainerStyle={styles.yearGrid}>
                {years.map((year) => (
                  <Pressable
                    key={year}
                    accessibilityRole="button"
                    accessibilityState={{ selected: year === view.year }}
                    onPress={() => {
                      setView({ year, month: view.month });
                      setMode("days");
                    }}
                    style={[styles.year, year === view.year ? styles.selected : null]}
                  >
                    <AppText color={year === view.year ? "onBrand" : "text"}>{String(year)}</AppText>
                  </Pressable>
                ))}
              </ScrollView>
            ) : (
              <View>
                <View style={styles.week}>
                  {weekdayNames(locale).map((name, index) => (
                    <View key={index} style={{ width: cell, alignItems: "center" }}>
                      <AppText variant="caption" color="textSecondary">
                        {name}
                      </AppText>
                    </View>
                  ))}
                </View>
                <View style={styles.grid}>
                  {cells.map((day, index) => {
                    if (day === null) return <View key={`e${index}`} style={{ width: cell, height: cell }} />;
                    const future = isFuture(day);
                    const selected = chosen !== null && chosen.year === view.year && chosen.month === view.month && chosen.day === day;
                    return (
                      <Pressable
                        key={day}
                        accessibilityRole="button"
                        accessibilityLabel={String(day)}
                        accessibilityState={{ selected, disabled: future }}
                        disabled={future}
                        onPress={() => {
                          onChange(toIso(view.year, view.month, day));
                          setOpen(false);
                        }}
                        style={[{ width: cell, height: cell }, styles.day, selected ? styles.selected : null]}
                        testID={testID ? `${testID}-day-${day}` : undefined}
                      >
                        <AppText color={selected ? "onBrand" : future ? "textDisabled" : "text"}>{String(day)}</AppText>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            )}
            <Button variant="secondary" label={dialog.close} onPress={() => setOpen(false)} />
          </View>
        </View>
      </Modal>
    </View>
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
  monthRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  arrow: { width: control.iconButton, height: control.iconButton, alignItems: "center", justifyContent: "center", borderRadius: radius.full },
  monthTitle: { flexDirection: "row", alignItems: "center", gap: space[1], paddingVertical: space[2] },
  week: { flexDirection: "row" },
  grid: { flexDirection: "row", flexWrap: "wrap" },
  day: { alignItems: "center", justifyContent: "center", borderRadius: radius.full },
  selected: { backgroundColor: gradient.green[0] },
  years: { maxHeight: 280 },
  yearGrid: { flexDirection: "row", flexWrap: "wrap", gap: space[2] },
  year: { width: "30%", paddingVertical: space[3], alignItems: "center", borderRadius: radius.sm },
});
