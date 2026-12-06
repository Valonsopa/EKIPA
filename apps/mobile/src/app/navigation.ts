import { useEffect } from "react";
import { BackHandler } from "react-native";
import { getCopy, type Locale } from "@ekipa/i18n";
import { fill } from "../theme/format";
import { useApp, type Route } from "./AppContext";

/** The title a route shows in its header, used for "Back to {parent}". */
export function routeTitle(locale: Locale, route: Route): string {
  const copy = getCopy(locale);
  switch (route.name) {
    case "home":
      return copy.ui.tabHome;
    case "matches":
      return copy.ui.tabMatches;
    case "teams":
      return copy.ui.tabTeams;
    case "search":
      return copy.ui.tabSearch;
    case "chats":
      return copy.ui.tabChats;
    case "storyViewer":
    case "storyCreate":
      return copy.stories.title;
    case "profile":
      return copy.ui.tabProfile;
    default:
      return copy.nav[route.name];
  }
}

/** Header back button for a sub-screen: goes to the real parent and names it. */
export function useBack(): { onPress: () => void; accessibilityLabel: string } {
  const { stack, locale, back } = useApp();
  const parent = stack.length > 1 ? stack[stack.length - 2] : undefined;
  const label = parent ? fill(getCopy(locale).ui.backTo, { parent: routeTitle(locale, parent) }) : getCopy(locale).ui.tabHome;
  return { onPress: back, accessibilityLabel: label };
}

/**
 * Android back for a view that lives inside one route (team detail inside Teams, a tournament inside
 * Tournaments, the QR view inside Team matches): while `active`, the hardware back closes that view instead of
 * leaving the route, so back always goes to the real parent.
 */
export function useHardwareBack(active: boolean, onBack: () => void): void {
  useEffect(() => {
    if (!active) return undefined;
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      onBack();
      return true;
    });
    return () => subscription.remove();
  }, [active, onBack]);
}
