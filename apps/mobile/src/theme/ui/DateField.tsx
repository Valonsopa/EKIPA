import { useMemo, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import type { Locale } from "@ekipa/i18n";
import { localeTag } from "../../lib/time";
import { color, control, iconSize, radius, space, textColor } from "../tokens";
import { AppText } from "./AppText";
import { Icon } from "./Icon";
import { PickerDialog } from "./PickerDialog";

export type DateFieldProps = {
  label: string;
  /** `YYYY-MM-DD`, or empty when the date is not complete. */
  value: string;
  onChange: (value: string) => void;
  locale: Locale;
  helper?: string;
  error?: string;
  /** Texts: the three field names (also the list titles) and the close button. */
  dialog: { close: string; month: string; day: string; year: string };
  /** The latest date that can be picked (default: today). Years and days that would be later are not offered. */
  maxDate?: Date;
  testID?: string;
};

const pad = (n: number) => String(n).padStart(2, "0");
export const toIso = (year: number, month: number, day: number) => `${year}-${pad(month + 1)}-${pad(day)}`;

type Parts = { year: number | null; month: number | null; day: number | null };

function parseIso(value: string): Parts {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return match ? { year: +match[1], month: +match[2] - 1, day: +match[3] } : { year: null, month: null, day: null };
}

/** Whether year-month-day is a real calendar date (no 31 April, no 29 February in a common year). */
function exists(year: number, month: number, day: number): boolean {
  const date = new Date(Date.UTC(year, month, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month && date.getUTCDate() === day;
}

function monthName(locale: Locale, month: number): string {
  return new Date(Date.UTC(2021, month, 1)).toLocaleDateString(localeTag(locale), { month: "long", timeZone: "UTC" });
}

type Which = "month" | "day" | "year";

/**
 * A birthday input made of three dropdown lists: month, day and year. Each list scrolls and offers only values that
 * keep the date real and no later than `maxDate`, so an invalid date cannot be entered. `onChange` gets the full
 * `YYYY-MM-DD` once all three are chosen, and an empty string while the date is incomplete.
 */
export function DateField({ label, value, onChange, locale, helper, error, dialog, maxDate, testID }: DateFieldProps) {
  const [parts, setParts] = useState<Parts>(() => parseIso(value));
  const [open, setOpen] = useState<Which | null>(null);
  const latest = useMemo(() => maxDate ?? new Date(), [maxDate]);
  const latestUtc = Date.UTC(latest.getFullYear(), latest.getMonth(), latest.getDate());
  const { month, day, year } = parts;

  const days = month === null ? 31 : new Date(Date.UTC(2024, month + 1, 0)).getUTCDate();
  const allowed = (y: number, m: number | null, d: number | null) =>
    (m === null || d === null || exists(y, m, d)) && (m === null || d === null || Date.UTC(y, m, d) <= latestUtc) && Date.UTC(y, m ?? 0, d ?? 1) <= latestUtc;
  const years = Array.from({ length: 111 }, (_, i) => latest.getFullYear() - i).filter((y) => allowed(y, month, day));

  function commit(next: Parts) {
    // Drop a choice the new one makes impossible: 31 after switching to February, 29 February in a common year.
    let { year: y, month: m, day: d } = next;
    if (m !== null && d !== null && d > new Date(Date.UTC(2024, m + 1, 0)).getUTCDate()) d = null;
    if (y !== null && !allowed(y, m, d)) y = null;
    setParts({ year: y, month: m, day: d });
    onChange(y !== null && m !== null && d !== null ? toIso(y, m, d) : "");
  }

  const id = (suffix: string) => (testID ? `${testID}-${suffix}` : undefined);
  const fields: Array<{ which: Which; text: string | null; flex: number }> = [
    { which: "month", text: month === null ? null : monthName(locale, month), flex: 1.7 },
    { which: "day", text: day === null ? null : String(day), flex: 1 },
    { which: "year", text: year === null ? null : String(year), flex: 1.2 },
  ];

  return (
    <View style={styles.wrapper}>
      <AppText variant="label">{label}</AppText>
      <View style={styles.row}>
        {fields.map(({ which, text, flex }) => (
          <Pressable
            key={which}
            accessibilityRole="button"
            accessibilityLabel={`${dialog[which]}${text ? `: ${text}` : ""}`}
            onPress={() => setOpen(which)}
            style={[styles.field, { flex }, error ? styles.fieldError : null]}
            testID={id(which)}
          >
            <AppText color={text ? "text" : "textTertiary"} numberOfLines={1} style={styles.fieldText}>
              {text ?? dialog[which]}
            </AppText>
            <Icon name="dropdown" size={iconSize.inline} color={textColor.textSecondary} />
          </Pressable>
        ))}
      </View>
      {error ? (
        <AppText variant="caption" color="error">
          {error}
        </AppText>
      ) : helper ? (
        <AppText variant="caption" color="textSecondary">
          {helper}
        </AppText>
      ) : null}
      <PickerDialog
        visible={open === "month"}
        title={dialog.month}
        options={Array.from({ length: 12 }, (_, m) => ({ value: String(m), label: monthName(locale, m) }))}
        selected={month === null ? null : String(month)}
        onSelect={(v) => {
          commit({ ...parts, month: Number(v) });
          setOpen(null);
        }}
        onClose={() => setOpen(null)}
        closeLabel={dialog.close}
        testID={id("month-list")}
      />
      <PickerDialog
        visible={open === "day"}
        title={dialog.day}
        options={Array.from({ length: days }, (_, i) => ({ value: String(i + 1), label: String(i + 1) }))}
        selected={day === null ? null : String(day)}
        onSelect={(v) => {
          commit({ ...parts, day: Number(v) });
          setOpen(null);
        }}
        onClose={() => setOpen(null)}
        closeLabel={dialog.close}
        testID={id("day-list")}
      />
      <PickerDialog
        visible={open === "year"}
        title={dialog.year}
        options={years.map((y) => ({ value: String(y), label: String(y) }))}
        selected={year === null ? null : String(year)}
        onSelect={(v) => {
          commit({ ...parts, year: Number(v) });
          setOpen(null);
        }}
        onClose={() => setOpen(null)}
        closeLabel={dialog.close}
        testID={id("year-list")}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { gap: space[2] },
  row: { flexDirection: "row", gap: space[2] },
  field: {
    minHeight: control.inputHeight,
    flexDirection: "row",
    alignItems: "center",
    gap: space[1],
    borderRadius: radius.sm,
    paddingHorizontal: space[3],
    backgroundColor: color.surface,
    borderWidth: control.borderWidth,
    borderColor: color.borderStrong,
  },
  fieldError: { borderColor: color.status.error.fg },
  fieldText: { flex: 1 },
});
