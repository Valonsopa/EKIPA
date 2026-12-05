/**
 * Sport metadata the screens need: which icon a sport uses and its colour (the colours live in tokens.ts).
 */
import type { IconName } from "./icons";
import { SPORT_COLORS, SPORT_PALETTE, gradient } from "./tokens";

/** Activity slugs that share another sport's glyph. */
export const SPORT_ALIASES: Readonly<Record<string, string>> = {
  "counter-strike-2": "esports",
  futsal: "football",
};

const SPORT_ICON_NAMES: Readonly<Record<string, IconName>> = {
  football: "football",
  basketball: "basketball",
  volleyball: "volleyball",
  tennis: "tennis",
  padel: "tennis",
  "table-tennis": "tableTennis",
  running: "running",
  swimming: "swimming",
  cycling: "cycling",
  esports: "esports",
};

/** The known sport ids (after alias resolution), in display order. */
export const SPORT_IDS = Object.keys(SPORT_ICON_NAMES);

/** Resolves an activity slug (for example "counter-strike-2") to the sport id used for its icon. */
export function resolveSportId(slug: string | null | undefined): string {
  const value = slug ?? "";
  return SPORT_ALIASES[value] ?? value;
}

/** The icon for an activity slug; unknown sports get the generic glyph. */
export function sportIconName(slug: string | null | undefined): IconName {
  return SPORT_ICON_NAMES[resolveSportId(slug)] ?? "sportGeneric";
}

/** What screens pass to sport-aware components: the slug and the localised name from the activity catalogue. */
export type SportRef = { slug: string; name: string };

/** One vivid colour per sport (tokens.ts); the backdrop breathes through SPORT_PALETTE. */
export { SPORT_COLORS, SPORT_PALETTE };

/** The colour for an activity slug; unknown sports use the brand glow. */
export function sportColor(slug: string | null | undefined): string {
  return SPORT_COLORS[resolveSportId(slug)] ?? gradient.glow;
}
