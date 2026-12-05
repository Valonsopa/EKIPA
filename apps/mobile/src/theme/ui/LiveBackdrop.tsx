import { useEffect, useRef, useState } from "react";
import { Animated, Easing, StyleSheet, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useReducedMotion } from "../motion";
import { BACKDROP_PALETTE, BACKDROP_STATIC, backdropAlpha, color } from "../tokens";

const alphaHex = (alpha: number) => Math.round(alpha * 255).toString(16).padStart(2, "0");

/** How long one colour takes to melt into the next. */
const FADE_MS = 16000;

/** A soft colour wash from the top of the screen: the sport colour at 44% fading to the dark base. */
function Wash({ tint }: { tint: string }) {
  return (
    <LinearGradient
      pointerEvents="none"
      colors={[`${tint}${alphaHex(backdropAlpha.top)}`, `${tint}${alphaHex(backdropAlpha.card)}`, `${tint}${alphaHex(backdropAlpha.low)}`, `${tint}00`]}
      locations={[0, 0.25, 0.6, 1]}
      start={{ x: 0.2, y: 0 }}
      end={{ x: 0.8, y: 1 }}
      style={StyleSheet.absoluteFill}
    />
  );
}

/**
 * The backdrop behind every screen: a dark base with a green glow. Static dark green by default; on the welcome screen (`breathing`) it slowly changes (football
 * green, basketball orange, ping-pong pink, esports violet, ...). Two washes cross-fade, so it "breathes".
 * Static with Reduce motion on, and in tests.
 */
export function LiveBackdrop({ breathing = false }: { breathing?: boolean }) {
  const reduced = useReducedMotion();
  const animate = breathing && !reduced && process.env.NODE_ENV !== "test";
  const [index, setIndex] = useState(0);
  const fade = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!animate) return undefined;
    const run = Animated.timing(fade, {
      toValue: 1,
      duration: FADE_MS,
      easing: Easing.inOut(Easing.sin),
      useNativeDriver: true,
    });
    run.start(({ finished }) => {
      if (finished) {
        fade.setValue(0);
        setIndex((current) => (current + 1) % BACKDROP_PALETTE.length);
      }
    });
    return () => run.stop();
  }, [animate, fade, index]);

  const current = breathing ? BACKDROP_PALETTE[index % BACKDROP_PALETTE.length] : BACKDROP_STATIC;
  const next = BACKDROP_PALETTE[(index + 1) % BACKDROP_PALETTE.length];
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.base]} testID="live-backdrop">
      <Wash tint={current} />
      {animate ? (
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: fade }]}>
          <Wash tint={next} />
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  base: { backgroundColor: color.bg },
});
