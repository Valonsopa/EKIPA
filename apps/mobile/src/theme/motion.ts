/**
 * Motion helpers (spec 9). Native driver only. With "Reduce motion" on, scale and loops are replaced by the
 * spec's alternatives (colour swap only, static).
 */
import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, PixelRatio, useWindowDimensions } from "react-native";
import { LARGE_FONT_SCALE, layout, motion } from "./tokens";

/** True when the OS "Reduce motion" setting is on. Updates live. */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (active) setReduced(enabled);
      })
      .catch(() => undefined);
    const subscription = AccessibilityInfo.addEventListener("reduceMotionChanged", (enabled: boolean) => {
      if (active) setReduced(enabled);
    });
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);
  return reduced;
}

/**
 * Press-in / press-out scale for buttons (1 → 0.98, 80 ms in, 120 ms out). Returns the animated value and the
 * two handlers; with reduced motion the scale never changes (the colour swap still happens).
 */
export function usePressScale(target: number = motion.pressScale) {
  const reduced = useReducedMotion();
  const scale = useRef(new Animated.Value(1)).current;
  function animate(toValue: number, duration: number) {
    if (reduced) {
      scale.setValue(1);
      return;
    }
    Animated.timing(scale, {
      toValue,
      duration,
      easing: motion.easing.press,
      useNativeDriver: true,
    }).start();
  }
  return {
    scale,
    onPressIn: () => animate(target, motion.duration.pressIn),
    onPressOut: () => animate(1, motion.duration.pressOut),
  };
}

/**
 * An opacity loop (Live dot, skeleton). Static at 1 with reduced motion. Stops on unmount.
 */
export function useOpacityLoop(minOpacity: number, duration: number, enabled = true): Animated.Value {
  const reduced = useReducedMotion();
  const value = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (reduced || !enabled) {
      value.setValue(1);
      return undefined;
    }
    const half = duration / 2;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(value, { toValue: minOpacity, duration: half, easing: motion.easing.inOut, useNativeDriver: true }),
        Animated.timing(value, { toValue: 1, duration: half, easing: motion.easing.inOut, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [duration, enabled, minOpacity, reduced, value]);
  return value;
}

/**
 * True at font scale ≥ 1.5 or window width < 360: rows stack, dialog buttons stack and chip rows wrap
 * (spec 3.2, 6.6).
 */
export function useLargeText(): boolean {
  const { fontScale, width } = useWindowDimensions();
  const scale = fontScale || PixelRatio.getFontScale();
  return scale >= LARGE_FONT_SCALE || width < layout.narrowWidth;
}

/** Screen side padding for the current window width (16, or 20 at 428 and above). */
export function useScreenPadding(): number {
  const { width } = useWindowDimensions();
  return width >= layout.wideBreakpoint ? layout.screenPaddingWide : layout.screenPadding;
}
