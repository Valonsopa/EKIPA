/**
 * App-wide state the signed-in screens share: language, sports catalogue, my profile, Home city and navigation.
 * Screens read it with `useApp()`; tests wrap a screen in `AppContext.Provider` with a fake value.
 */
import { createContext, useContext } from "react";
import type { Locale } from "@ekipa/i18n";
import type { Activity, Profile } from "../api";
import type { CityId } from "../lib/cities";

export type TabRoute = "home" | "matches" | "teams" | "chats" | "profile";

export type Route =
  | { name: TabRoute }
  | { name: "search"; autoFocus?: boolean }
  | { name: "storyViewer"; userId: string }
  | { name: "storyCreate" }
  | { name: "matchDetail"; matchId: string }
  | { name: "matchCreate"; venue?: { id: string; name: string; city: string } }
  | { name: "venues" }
  | { name: "squads" }
  | { name: "teamMatches" }
  | { name: "tournaments" }
  | { name: "profileEdit" }
  | { name: "profileSports" }
  | { name: "profileDetails" }
  | { name: "leaderboard" }
  | { name: "inbox" }
  | { name: "notifications" }
  | { name: "conversation"; conversationId: string; title?: string }
  | { name: "playerProfile"; playerId: string }
  | { name: "profileCompletion" }
  | { name: "lookingToPlay" }
  | { name: "friends" }
  | { name: "settings" }
  | { name: "esports" }
  | { name: "safety" };

export type AppContextValue = {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  activities: readonly Activity[];
  me: Profile | null;
  /** Reloads my profile (after editing it or adding sports). */
  refreshMe: () => Promise<void>;
  /** Home city: saved choice, else the profile city. Null until chosen. */
  city: CityId | null;
  setCity: (city: CityId) => void;
  push: (route: Route) => void;
  back: () => void;
  goTab: (tab: TabRoute) => void;
  /** The current route stack (for "Back to {parent}" labels). */
  stack: readonly Route[];
  /** A request answered 401 after refresh: clear the session and show sign-in. */
  onSessionExpired: () => void;
  signOut: () => Promise<void>;
};

const noop = () => undefined;

export const AppContext = createContext<AppContextValue>({
  locale: "sq",
  setLocale: noop,
  activities: [],
  me: null,
  refreshMe: async () => undefined,
  city: null,
  setCity: noop,
  push: noop,
  back: noop,
  goTab: noop,
  stack: [],
  onSessionExpired: noop,
  signOut: async () => undefined,
});

export function useApp(): AppContextValue {
  return useContext(AppContext);
}

export function activityName(activities: readonly Activity[], slug: string, fallback?: string): string {
  return activities.find((activity) => activity.slug === slug)?.name ?? fallback ?? slug;
}
