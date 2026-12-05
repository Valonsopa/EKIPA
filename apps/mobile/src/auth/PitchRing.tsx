import { StyleSheet, View } from "react-native";
import { gradient } from "../theme/tokens";

/** The EKIPA mark: a pitch ring with the halfway line and the centre spot, drawn in green with no background. */
export function PitchRing({ size = 96 }: { size?: number }) {
  const stroke = Math.round(size * 0.052);
  const ring = Math.round(size * 0.62);
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }} accessible={false} testID="pitch-ring">
      <View style={{ width: ring, height: ring, borderRadius: ring, borderWidth: stroke, borderColor: gradient.green[0] }} />
      <View style={[styles.bar, { width: size * 0.92, height: stroke, top: (size - stroke) / 2 }]} />
      <View style={[styles.dot, { width: stroke * 2.6, height: stroke * 2.6, borderRadius: stroke * 1.3, top: size / 2 - stroke * 1.3 }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { position: "absolute", backgroundColor: gradient.green[0] },
  dot: { position: "absolute", backgroundColor: gradient.green[0] },
});
