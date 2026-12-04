/**
 * Font loading (spec 3.1). The keys are the export names of the @expo-google-fonts packages and equal the
 * family names in `fontFamily` (tokens.ts). Each weight is imported from its own sub-path so only the five
 * weights we use are bundled.
 */
import { createContext, useContext, useEffect, useState } from "react";
import { useFonts } from "expo-font";
import { FiraSansExtraCondensed_600SemiBold } from "@expo-google-fonts/fira-sans-extra-condensed/600SemiBold";
import { FiraSansExtraCondensed_700Bold } from "@expo-google-fonts/fira-sans-extra-condensed/700Bold";
import { IBMPlexSans_400Regular } from "@expo-google-fonts/ibm-plex-sans/400Regular";
import { IBMPlexSans_500Medium } from "@expo-google-fonts/ibm-plex-sans/500Medium";
import { IBMPlexSans_600SemiBold } from "@expo-google-fonts/ibm-plex-sans/600SemiBold";
import { fontFamily } from "./tokens";

export const FONT_ASSETS = {
  [fontFamily.display600]: FiraSansExtraCondensed_600SemiBold,
  [fontFamily.display700]: FiraSansExtraCondensed_700Bold,
  [fontFamily.text400]: IBMPlexSans_400Regular,
  [fontFamily.text500]: IBMPlexSans_500Medium,
  [fontFamily.text600]: IBMPlexSans_600SemiBold,
} as const;

/** "loading" until useFonts settles, then "loaded" or "fallback" (system fonts; the app keeps working). */
export type FontStatus = "loading" | "loaded" | "fallback";

/** After this long without a result the app continues with system fonts rather than waiting. */
export const FONT_LOAD_TIMEOUT_MS = 4000;

export function useAppFonts(timeoutMs: number = FONT_LOAD_TIMEOUT_MS): FontStatus {
  const [loaded, error] = useFonts(FONT_ASSETS);
  const [timedOut, setTimedOut] = useState(false);
  useEffect(() => {
    if (loaded || error) return undefined;
    const timer = setTimeout(() => setTimedOut(true), timeoutMs);
    return () => clearTimeout(timer);
  }, [error, loaded, timeoutMs]);
  if (loaded) return "loaded";
  if (error || timedOut) return "fallback";
  return "loading";
}

/**
 * Whether `AppText` and the components may use the custom families. Defaults to `false` (system fonts) so
 * anything rendered outside `FontsReadyProvider` never references a family that is not registered.
 */
const FontsReadyContext = createContext(false);
export const FontsReadyProvider = FontsReadyContext.Provider;

export function useFontsReady(): boolean {
  return useContext(FontsReadyContext);
}
