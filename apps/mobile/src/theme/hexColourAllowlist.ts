/**
 * Files that still contain hex colour literals (for example #A78BFA in quotes) outside src/theme/tokens.ts.
 *
 * Rule (docs/design/brand-and-ui.md section 13): tokens.ts is the ONLY file with hex values. Screens use
 * tokens and the shared components from src/theme. This list holds the screens that predate the design system.
 * The screen rebuild removes hex values file by file and deletes each entry here; the test
 * src/theme/__tests__/noHexColours.test.ts fails if a listed file is already clean (so the list only shrinks)
 * and if any file NOT on the list contains a hex literal. The target is an empty list.
 *
 * Paths are relative to apps/mobile, with forward slashes.
 */
export const HEX_COLOUR_ALLOWLIST: readonly string[] = [
  "App.tsx",
  "src/auth/AuthScreen.tsx",
  "src/esports/EsportsPanel.tsx",
  "src/explore/ExploreScreen.tsx",
  "src/explore/VenueSearchScreen.tsx",
  "src/matches/MatchScreen.tsx",
  "src/moderation/AccountSafetyPanel.tsx",
  "src/moderation/ReportButton.tsx",
  "src/profile/ProfileScreen.tsx",
  "src/search/PlayerSearchScreen.tsx",
  "src/squads/CasualSquadScreen.tsx",
  "src/teams/OfficialTeamScreen.tsx",
  "src/teams/QrCheckInScreen.tsx",
  // QR modules must be pure black on white; move these two values into tokens.ts when this file is touched.
  "src/teams/QrCode.tsx",
  "src/teams/TeamAvailabilityPanel.tsx",
  "src/teams/TeamMatchScreen.tsx",
  "src/tournaments/BracketView.tsx",
  "src/tournaments/StandingsView.tsx",
  "src/tournaments/TournamentScreen.tsx",
];
