/**
 * The photograph behind a match card, one per sport. Images are bundled, small (about 10 KB each) and only ever
 * shown faintly (SPORT_PHOTO_OPACITY) under a dark overlay, so they act as texture and never carry information.
 *
 * `table-tennis` and any sport without a photo get the generic image (original pitch markings, not a photograph).
 * Licence and source of the photographs: see docs/specs/mobile-sport-theme-redesign (D11 in the upgrade decision
 * log: the owner still has to approve the assets before release).
 */
import type { ImageSourcePropType } from "react-native";
import { resolveSportId } from "./sports";

/** Visual strength of the photo: 8 to 15 percent. */
export const SPORT_PHOTO_OPACITY = 0.14;

/** Dark overlay over the photo, top to bottom, so text on the card keeps its contrast. */
export const SPORT_PHOTO_OVERLAY = ["rgba(10,10,18,0.15)", "rgba(10,10,18,0.55)"] as const;

const GENERIC: ImageSourcePropType = require("../../assets/sport-cards/generic.webp");

const PHOTOS: Readonly<Record<string, ImageSourcePropType>> = {
  football: require("../../assets/sport-cards/football.webp"),
  basketball: require("../../assets/sport-cards/basketball.webp"),
  volleyball: require("../../assets/sport-cards/volleyball.webp"),
  tennis: require("../../assets/sport-cards/tennis.webp"),
  running: require("../../assets/sport-cards/running.webp"),
  swimming: require("../../assets/sport-cards/swimming.webp"),
  cycling: require("../../assets/sport-cards/cycling.webp"),
  esports: require("../../assets/sport-cards/esports.webp"),
};

/** Activity slugs that borrow another sport's photograph (on top of SPORT_ALIASES: futsal, counter-strike-2). */
const PHOTO_ALIASES: Readonly<Record<string, string>> = { padel: "tennis" };

/** The sport ids that have a real photograph. */
export const PHOTO_SPORT_IDS = Object.keys(PHOTOS);

/** The image for an activity slug; unknown or missing sports get the generic image. */
export function sportImageSource(slug: string | null | undefined): ImageSourcePropType {
  const id = resolveSportId(slug);
  return PHOTOS[PHOTO_ALIASES[id] ?? id] ?? GENERIC;
}

/** True when the slug resolves to the generic fallback instead of a sport photograph. */
export function usesGenericImage(slug: string | null | undefined): boolean {
  return sportImageSource(slug) === GENERIC;
}
