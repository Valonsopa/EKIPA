/**
 * Icon allowlist (spec 7). One family: MaterialCommunityIcons from @expo/vector-icons. Screens use the
 * `Icon` component with one of these concept names and never import an icon font directly.
 *
 * Additions beyond the spec table, kept to what the components need:
 * - `eye-outline` / `eye-off-outline`: show/hide password button (spec 6.3).
 * - filled tab variants `home`, `calendar-blank`, `shield`, `account-circle` (spec 6.11: filled when selected).
 * - `trophy-outline`: fallback for a sport without its own glyph.
 * - `chat-outline` / `chat`: the Chats tab; `send`: sending a message.
 */
export const ICONS = {
  // Tabs
  home: "home-outline",
  homeSelected: "home",
  matches: "calendar-blank-outline",
  matchesSelected: "calendar-blank",
  teams: "shield-outline",
  teamsSelected: "shield",
  search: "magnify",
  chats: "chat-outline",
  chatsSelected: "chat",
  send: "send",
  profile: "account-circle-outline",
  profileSelected: "account-circle",
  calendar: "calendar-month-outline",
  // Sign-in providers
  apple: "apple",
  google: "google",
  steam: "steam",
  email: "email-outline",
  // Navigation
  back: "chevron-left",
  disclosure: "chevron-right",
  close: "close",
  dropdown: "chevron-down",
  // Actions
  create: "plus",
  check: "check",
  more: "dots-horizontal",
  filter: "tune-variant",
  share: "share-variant-outline",
  notifications: "bell-outline",
  show: "eye-outline",
  hide: "eye-off-outline",
  // Facts
  time: "clock-outline",
  place: "map-marker-outline",
  people: "account-multiple-outline",
  venue: "soccer-field",
  // Status
  error: "alert-circle-outline",
  info: "information-outline",
  success: "check-circle-outline",
  locked: "lock-outline",
  offline: "wifi-off",
  // Safety
  report: "flag-outline",
  block: "account-cancel-outline",
  // Teams, tournaments, referee, check-in
  verified: "shield-check-outline",
  tournament: "tournament",
  referee: "whistle-outline",
  checkIn: "qrcode-scan",
  // Sports
  football: "soccer",
  basketball: "basketball",
  volleyball: "volleyball",
  tennis: "tennis",
  tableTennis: "table-tennis",
  running: "run",
  swimming: "swim",
  cycling: "bike",
  esports: "gamepad-variant-outline",
  sportGeneric: "trophy-outline",
} as const;

export type IconName = keyof typeof ICONS;
export type IconGlyph = (typeof ICONS)[IconName];

/** Which status icon goes with each tone (banners, inline messages). */
export const TONE_ICONS = {
  error: "error",
  warning: "error",
  success: "success",
  info: "info",
} as const satisfies Record<"error" | "warning" | "success" | "info", IconName>;
