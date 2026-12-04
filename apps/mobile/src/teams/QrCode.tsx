import { useMemo } from "react";
import { StyleSheet, View } from "react-native";
import { color, radius } from "../theme";
import { create } from "qrcode";

type Props = {
  value: string;
  /** Width and height of the code in points, quiet zone included. */
  size?: number;
  accessibilityLabel: string;
};

type Run = { start: number; length: number };

/** The dark cells of one QR row, merged into runs so a row needs only a few views. */
export function qrRows(value: string): { size: number; rows: Run[][] } {
  const matrix = create(value, { errorCorrectionLevel: "M" }).modules;
  const rows: Run[][] = [];
  for (let row = 0; row < matrix.size; row += 1) {
    const runs: Run[] = [];
    let start = -1;
    for (let column = 0; column <= matrix.size; column += 1) {
      const dark = column < matrix.size && matrix.get(row, column) === 1;
      if (dark && start < 0) start = column;
      if (!dark && start >= 0) {
        runs.push({ start, length: column - start });
        start = -1;
      }
    }
    rows.push(runs);
  }
  return { size: matrix.size, rows };
}

/** Draws a QR code with plain views, so no native SVG module is needed. */
export function QrCode({ value, size = 240, accessibilityLabel }: Props) {
  const { size: modules, rows } = useMemo(() => qrRows(value), [value]);
  const quiet = 4;
  const cell = size / (modules + quiet * 2);
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel}
      testID="check-in-qr"
      style={[styles.code, { width: size, height: size, padding: cell * quiet }]}
    >
      {rows.map((runs, row) => (
        <View key={row} style={{ height: cell, width: cell * modules }}>
          {runs.map((run) => (
            <View
              key={run.start}
              style={[styles.dark, { left: run.start * cell, width: run.length * cell, height: cell }]}
            />
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  code: { backgroundColor: color.qr.light, borderRadius: radius.md, alignSelf: "center" },
  dark: { position: "absolute", top: 0, backgroundColor: color.qr.dark },
});
