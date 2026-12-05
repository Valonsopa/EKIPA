import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AccessibilityInfo, Animated, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useReducedMotion } from "../motion";
import { color, elevation, iconSize, layout, motion, radius, space, touch } from "../tokens";
import { AppText } from "./AppText";
import { Icon } from "./Icon";

export type ToastOptions = {
  /** Optional action ("Undo"); the toast then stays 6 s instead of 4 s. */
  action?: { label: string; onPress: () => void };
};

type ToastState = { id: number; message: string; action?: ToastOptions["action"] };

type ToastApi = { show: (message: string, options?: ToastOptions) => void };

const ToastContext = createContext<ToastApi>({ show: () => undefined });

/** Confirms something the user just did (spec 6.12). Errors are never shown only in a toast. */
export function useToast(): ToastApi {
  return useContext(ToastContext);
}

const DURATION_MS = 3000;
const DURATION_WITH_ACTION_MS = 6000;
const SCREEN_READER_DURATION_MS = 12000;
const SLIDE_DISTANCE = 16;

/**
 * Hosts one toast at a time. It slides down under the header (never from the bottom: dev-menu zone and keyboard)
 * and is announced to screen readers.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastState | null>(null);
  const counter = useRef(0);
  const show = useCallback((message: string, options?: ToastOptions) => {
    counter.current += 1;
    setToast({ id: counter.current, message, action: options?.action });
    AccessibilityInfo.announceForAccessibility?.(message);
  }, []);
  const api = useMemo(() => ({ show }), [show]);
  return (
    <ToastContext.Provider value={api}>
      <View style={styles.fill}>
        {children}
        {toast ? <ToastView key={toast.id} toast={toast} onHide={() => setToast(null)} /> : null}
      </View>
    </ToastContext.Provider>
  );
}

function ToastView({ toast, onHide }: { toast: ToastState; onHide: () => void }) {
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const opacity = useRef(new Animated.Value(0)).current;
  const offset = useRef(new Animated.Value(reduced ? 0 : -SLIDE_DISTANCE)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration: motion.duration.toastIn, easing: motion.easing.out, useNativeDriver: true }),
      Animated.timing(offset, { toValue: 0, duration: motion.duration.toastIn, easing: motion.easing.out, useNativeDriver: true }),
    ]).start();
    let timer = setTimeout(hide, toast.action ? DURATION_WITH_ACTION_MS : DURATION_MS);
    let active = true;
    // WCAG 2.2.1: screen reader users need longer to hear the message and reach the action.
    AccessibilityInfo.isScreenReaderEnabled?.()
      ?.then((enabled) => {
        if (!active || !enabled) return;
        clearTimeout(timer);
        timer = setTimeout(hide, SCREEN_READER_DURATION_MS);
      })
      .catch(() => undefined);
    return () => {
      active = false;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function hide() {
    Animated.timing(opacity, { toValue: 0, duration: motion.duration.toastOut, easing: motion.easing.in, useNativeDriver: true }).start(
      () => onHide(),
    );
  }

  return (
    <Animated.View
      pointerEvents="box-none"
      style={[styles.host, { top: insets.top + layout.headerHeight + space[2], opacity, transform: [{ translateY: offset }] }]}
    >
      {/* A View, not a Pressable: an accessible parent would hide the action button from screen readers. */}
      <View accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.toast} testID="toast">
        <Pressable onPress={hide} hitSlop={space[1]} style={styles.body} testID="toast-body">
          <Icon name="success" size={iconSize.inline} color={color.textInverse} />
          <AppText variant="bodyStrong" color="textInverse" style={styles.message}>
            {toast.message}
          </AppText>
        </Pressable>
        {toast.action ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              toast.action?.onPress();
              hide();
            }}
            style={styles.action}
          >
            <AppText variant="button" style={styles.actionText}>
              {toast.action.label}
            </AppText>
          </Pressable>
        ) : null}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  host: { position: "absolute", left: layout.screenPadding, right: layout.screenPadding },
  toast: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[3],
    backgroundColor: color.text,
    borderRadius: radius.sm,
    paddingHorizontal: space[4],
    paddingVertical: space[2],
    ...elevation[2],
  },
  // One line is about 40 pt tall, so the toast covers as little of the screen under the header as possible.
  body: { flex: 1, minHeight: touch.min - space[2], flexDirection: "row", alignItems: "center", gap: space[3] },
  message: { flex: 1 },
  action: { minHeight: touch.min, justifyContent: "center", paddingHorizontal: space[2] },
  actionText: { color: color.brand[500] },
});
