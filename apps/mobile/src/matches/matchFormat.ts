/**
 * Match helpers shared by Home, Matches, Search and the match screens: MatchRow props, formats per sport and the
 * share text.
 */
import { getCopy, type Locale } from "@ekipa/i18n";
import { Linking, Share } from "react-native";
import type { Activity, Match } from "../api";
import { activityName } from "../app/AppContext";
import { displayCity } from "../lib/cities";
import { dayLabel, formatTime, isToday } from "../lib/time";
import { fill, type MatchRowProps } from "../theme";

export function isJoined(match: Match): boolean {
  return match.viewerStatus === "OWNER" || match.viewerStatus === "PARTICIPANT";
}

export function matchState(match: Match, now: Date = new Date()): "scheduled" | "live" | "cancelled" {
  if (match.status === "CANCELLED") return "cancelled";
  const start = Date.parse(match.startAt);
  const end = Date.parse(match.endAt);
  return now.getTime() >= start && now.getTime() < end ? "live" : "scheduled";
}

/** "Ulpiana pitch · Prishtinë", or just the city. */
export function matchPlace(locale: Locale, match: Match): string | undefined {
  const parts = [match.place?.trim(), match.city ? displayCity(locale, match.city) : undefined].filter(
    (part): part is string => Boolean(part),
  );
  return parts.length > 0 ? parts.join(" · ") : undefined;
}

export function matchRowProps(
  locale: Locale,
  activities: readonly Activity[],
  match: Match,
  now: Date = new Date(),
): Omit<MatchRowProps, "onPress" | "testID"> {
  return {
    locale,
    time: formatTime(locale, match.startAt),
    dayLabel: dayLabel(locale, match.startAt, now),
    isToday: isToday(match.startAt, now),
    title: match.title,
    sport: { slug: match.activitySlug, name: activityName(activities, match.activitySlug) },
    format: match.format ?? undefined,
    place: matchPlace(locale, match),
    taken: match.participantCount,
    capacity: match.maxPlayers,
    state: matchState(match, now),
    joined: isJoined(match),
  };
}

/** Formats offered per sport when creating a match; the first is the default. Players = 2 × side. */
export const SPORT_FORMATS: Readonly<Record<string, readonly string[]>> = {
  football: ["5v5", "6v6", "7v7", "8v8", "11v11"],
  futsal: ["5v5", "6v6"],
  basketball: ["3v3", "5v5"],
  volleyball: ["4v4", "6v6"],
  tennis: ["1v1", "2v2"],
  padel: ["2v2", "1v1"],
  "table-tennis": ["1v1", "2v2"],
  esports: ["5v5", "1v1", "2v2"],
  "counter-strike-2": ["5v5", "1v1", "2v2"],
};

export function formatsFor(activitySlug: string): readonly string[] {
  return SPORT_FORMATS[activitySlug] ?? [];
}

/** "5v5" → 10 players. */
export function capacityForFormat(format: string): number | null {
  const match = /^(\d+)v(\d+)$/.exec(format);
  if (!match) return null;
  return Number(match[1]) + Number(match[2]);
}

export function matchLink(matchId: string): string {
  return `ekipa://matches/${matchId}`;
}

export async function shareMatch(locale: Locale, activities: readonly Activity[], match: Match): Promise<void> {
  const copy = getCopy(locale);
  const message = fill(copy.matchUi.shareMessage, {
    title: match.title,
    sport: activityName(activities, match.activitySlug),
    day: dayLabel(locale, match.startAt),
    time: formatTime(locale, match.startAt),
    place: matchPlace(locale, match) ?? "",
    link: matchLink(match.id),
  });
  try {
    await Share.share({ message });
  } catch {
    // The share sheet was dismissed or is unavailable; nothing to do.
  }
}

/** Opens the maps app at the match place (or city). Returns false when there is nothing to search for. */
export async function openDirections(locale: Locale, match: Match): Promise<boolean> {
  const query = matchPlace(locale, match);
  if (!query) return false;
  try {
    await Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`);
    return true;
  } catch {
    return false;
  }
}
