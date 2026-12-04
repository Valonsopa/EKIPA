import { useEffect, useState } from "react";
import { Animated, StyleSheet, View, type DimensionValue } from "react-native";
import { getCopy, type Locale } from "@ekipa/i18n";
import type { IconName } from "../icons";
import { useOpacityLoop } from "../motion";
import { color, control, iconSize, layout, motion, radiusDetail, space, textColor } from "../tokens";
import { AppText } from "./AppText";
import { Button } from "./Button";
import { Icon } from "./Icon";

type Action = { label: string; onPress: () => void };

export type EmptyStateProps = {
  title: string;
  /** At most two sentences. */
  body?: string;
  /** Optional 32 pt icon in `textTertiary` (no illustrations, no emoji). */
  icon?: IconName;
  /** Main suggestion: a secondary button, or primary when `fullScreen`. */
  action?: Action;
  /** Second suggestion: a tertiary button. */
  secondaryAction?: Action;
  /** The empty state is the whole screen: the main action may be primary and a 48 pt top margin applies. */
  fullScreen?: boolean;
  testID?: string;
};

/** Empty state (spec 6.13): left-aligned, inside the section where content would be. */
export function EmptyState({ title, body, icon, action, secondaryAction, fullScreen = false, testID }: EmptyStateProps) {
  return (
    <View style={[styles.empty, fullScreen ? styles.emptyFull : null]} testID={testID}>
      {icon ? <Icon name={icon} size={iconSize.empty} color={textColor.textTertiary} /> : null}
      <AppText variant="headline" accessibilityRole="header">
        {title}
      </AppText>
      {body ? (
        <AppText variant="body" color="textSecondary">
          {body}
        </AppText>
      ) : null}
      {action || secondaryAction ? (
        <View style={styles.actions}>
          {action ? (
            <Button variant={fullScreen ? "primary" : "secondary"} label={action.label} onPress={action.onPress} />
          ) : null}
          {secondaryAction ? (
            <Button variant="tertiary" label={secondaryAction.label} onPress={secondaryAction.onPress} fullWidth={false} />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

export type ErrorStateProps = {
  locale: Locale;
  /** Defaults to the generic "That didn't go through." Prefer the specific, mapped message. */
  title?: string;
  message?: string;
  onRetry: () => void;
  retryLabel?: string;
  fullScreen?: boolean;
  testID?: string;
};

/** Error state (spec 6.13): an EmptyState with the error icon, the specific copy and "Try again". */
export function ErrorState({ locale, title, message, onRetry, retryLabel, fullScreen = false, testID }: ErrorStateProps) {
  const ui = getCopy(locale).ui;
  return (
    <View style={[styles.empty, fullScreen ? styles.emptyFull : null]} accessibilityRole="alert" testID={testID}>
      <Icon name="error" size={iconSize.empty} color={color.status.error.fg} />
      <AppText variant="headline">{title ?? ui.errorGenericTitle}</AppText>
      <AppText variant="body" color="textSecondary">
        {message ?? ui.errorGenericBody}
      </AppText>
      <View style={styles.actions}>
        <Button variant="secondary" label={retryLabel ?? ui.tryAgain} onPress={onRetry} />
      </View>
    </View>
  );
}

export type SkeletonProps = { width: DimensionValue; height: number; testID?: string };

/** One skeleton bar: `sunken`, radius 2, pulsing 1 → 0.55 → 1 over 1000 ms (static with reduced motion). */
export function Skeleton({ width, height, testID }: SkeletonProps) {
  const opacity = useOpacityLoop(motion.skeletonMinOpacity, motion.duration.skeletonLoop);
  return <Animated.View testID={testID} style={[styles.bar, { width, height, opacity }]} />;
}

/** Skeleton that mirrors the MatchRow anatomy: time block, two text bars (60% / 40%), spots block. */
export function SkeletonMatchRow() {
  return (
    <View style={styles.skeletonRow}>
      <Skeleton width={40} height={control.badgeHeight} />
      <View style={styles.skeletonBody}>
        <Skeleton width="60%" height={14} />
        <Skeleton width="40%" height={14} />
      </View>
      <Skeleton width={layout.venueThumb} height={14} />
    </View>
  );
}

/** Skeleton for rows with a 40 pt avatar or crest. */
export function SkeletonListRow() {
  return (
    <View style={styles.skeletonRow}>
      <Skeleton width={layout.avatar} height={layout.avatar} />
      <View style={styles.skeletonBody}>
        <Skeleton width="60%" height={14} />
        <Skeleton width="40%" height={14} />
      </View>
    </View>
  );
}

export type LoadingStateProps = {
  locale: Locale;
  /** Default 3. */
  rows?: number;
  variant?: "match" | "list";
  /** Only show after this delay (default 300 ms) to avoid flashes. */
  delayMs?: number;
  testID?: string;
};

/**
 * Loading (spec 6.13): skeleton rows that mirror the real rows, shown only after 300 ms. Never a full-screen
 * spinner. Announced as "Loading…".
 */
export function LoadingState({ locale, rows = 3, variant = "match", delayMs = layout.skeletonDelayMs, testID }: LoadingStateProps) {
  const [visible, setVisible] = useState(delayMs <= 0);
  useEffect(() => {
    if (delayMs <= 0) return undefined;
    const timer = setTimeout(() => setVisible(true), delayMs);
    return () => clearTimeout(timer);
  }, [delayMs]);
  const Row = variant === "match" ? SkeletonMatchRow : SkeletonListRow;
  return (
    <View
      testID={testID}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={getCopy(locale).ui.loading}
      accessibilityState={{ busy: true }}
    >
      {visible ? Array.from({ length: rows }, (_, index) => <Row key={index} />) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  empty: { alignItems: "flex-start", gap: space[2], paddingVertical: space[8] },
  emptyFull: { paddingTop: space[12] },
  actions: { alignSelf: "stretch", gap: space[3], marginTop: space[2] },
  bar: { backgroundColor: color.sunken, borderRadius: radiusDetail.skeleton },
  skeletonRow: {
    minHeight: layout.rowMinHeight,
    flexDirection: "row",
    alignItems: "center",
    gap: space[3],
    backgroundColor: color.surface,
    paddingVertical: space[3],
    paddingHorizontal: space[4],
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: color.divider,
  },
  skeletonBody: { flex: 1, gap: space[2] },
});
