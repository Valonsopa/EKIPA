# UI finish-gate review (launch-polish)

Date: 2026-12-05. Contract: `docs/design/brand-and-ui.md`. Scope: every phone screen in `apps/mobile` and every
admin page in `apps/admin`. Method: code-level review only. Docker and the API were down and no device was
available, so nothing was checked on screen. Anything that needs pixels is listed under "Remaining blockers".

**Decision: PASS on code, HOLD for release** until the device and human checks at the end are done.

## Checks that pass across the app

- No purple, gradients, glow, blur or glass in mobile or admin. The only "gradient" is the chip-row edge fade,
  built from stepped `bg` views. There are no hex colours outside `tokens.ts` (the test enforces this, and the
  allowlist is empty). Admin colours come only from `tokens.css`.
- No emoji in UI code or i18n strings. No `borderRadius: 999`. Opacity is not used for disabled states.
- Text goes through `AppText` variants. No `fontSize`, `fontFamily` or `fontWeight` is set in screens. No
  numeric spacing literals in screens (the one left, the bracket column width 190, moved to
  `layout.bracketRoundWidth`).
- Every screen uses `Screen`/`ScreenHeader`, so the header sits outside the scroll view, safe areas come from
  insets and nothing floats bottom-right ("Create" lives in the header).
- Chip rows wrap (6 options or fewer) or scroll edge to edge with a fade. At large text sizes they always wrap.
- `MatchRow` shows time, day, sport tag, format, place and city (contract §6 `place`/`city`/`format`) and
  spots left. Match detail shows the sport tag, format, place and city, a long date and time range, and the
  organiser.
- Admin is light, dense and table-first. It uses Plex and Fira, 4 px radii, one orange primary per page,
  a dashed disabled state and typed confirmations for destructive actions. It looks clearly different from
  the phone app.

## Systemic findings (fixed)

1. **Lists floated as inset white strips, not full-width blocks** (spec 4.2, 6.6). The rows sat inside the
   16 pt screen padding, so every list read as a row of borderless cards. **FIXED:** a new `RowGroup`
   component cancels the screen padding and adds a top hairline. It draws nothing when empty. It now wraps
   every list on Home, Matches, Match detail, Search, Teams, Team detail, Squads, Tournaments, Venues,
   Profile, Friends and Looking to play.
2. **Report and block showed as visible links or buttons under every row** (spec 6.6). This affected Search
   players and posts, Teams browse, Looking to play matches, and the Remove and Block buttons under every
   friend. **FIXED:** there is now a 44 × 44 overflow button (`OverflowButton`, `TeamRow.onMore`,
   `PlayerRow.onMore`). `ReportButton` gains a controlled `open`/`onOpenChange` mode, and the friend actions
   open from the overflow button.
3. **Back labels and Android back** (spec 6.1). Squads, Team matches and Tournaments always said "Back to
   Teams", even when you came from Home. Inside a route, the hardware back skipped team detail, tournament
   detail and the QR view and went straight to Home. **FIXED:** the route wrappers pass the real parent
   (`useBack`), and the new `useHardwareBack` closes the in-route view first. The tournament detail back
   button now reads "Back to Tournaments".
4. **Several orange primaries per screen** (spec 6.2). Accept on invitation rows in Matches, Teams and
   Friends, and Join on squad rows, were primary. **FIXED:** they are now `sm` secondary buttons.

## Phone screens

| Screen | Verdict | Notes |
|---|---|---|
| Splash / font gate | PASS | Wordmark only, paper background. |
| Auth: welcome, sign in, sign up, verify, forgot, reset | PASS | Back buttons name the real parent. Labelled fields. Wordmark only here. |
| Home | FIXED | The order matches spec 12: banner, next-match ticket, tonight in {city}, this week, shortcuts. Fixed: full-width row groups, section gap 32 → 24 (spec 4.1, which helps the iPhone SE fold), pressed state on the ticket. There is no hero and no slogan. |
| Matches | FIXED | Fixed: the "Today / Tomorrow / This week" chips became a `SegmentedControl` (spec 6.5 uses this exact example), with chips at large text sizes. Also row groups, a secondary Accept, and a tinted refresh control. |
| Match detail | FIXED | Removed the second Share button: the header icon is the only share, and Directions is the one inline action. Players and the invite list are in row groups. Refresh tint fixed. |
| Match create | PASS | Labelled fields, helpers before typing, an enabled submit with field errors and a sticky footer. Minor point: the chip-field error has no alert icon (TextField errors have one). |
| Search | FIXED | Results are in a row group. Report sits behind the overflow button (players and posts). The empty state names the filter that removes the most results. |
| Venues | FIXED | "Create a match here" was a loose link on paper between rows. It is now inside the venue row (`VenueRow.action`), and the list is a row group. |
| Teams (tab) | FIXED | The full create-team form was always open on the tab root, under the user's own teams. It is now a "Create an official team" row that opens the form, which still runs the eligibility check first. Browse report moved behind the overflow button. Row groups, secondary Accept. |
| Team detail | FIXED | Row groups for the header, roster and pending invites. Android back returns to the team list. |
| Team matches | FIXED | The challenge form came before the user's matches. The list is now first ("Your team's matches"), and the empty state says what makes a match appear. The back label names the real parent, and Android back closes the QR view first. |
| QR check-in | PASS | Back reads "Back to Team matches". |
| Squads | FIXED | Each squad was a white TeamRow with the description, a coloured "Open" word and a button on paper underneath. It is now one dense row: crest, name, sport · n/max · @owner, description, and one action or a "Full" badge. Copy: dropped the loan word "casual" (sq/en, and "Create casual match" too) and the generic error the spec quotes as a "Don't". The close confirm is now a question that names the squad, and its body states the consequence (sq/mk/en). |
| Tournaments | FIXED | Row groups. The empty state gets a body that says what to wait for (spec 10.4, without a city). |
| Tournament detail | FIXED | Back reads "Back to Tournaments", Android back returns to the list, and the teams and group games are in row groups. Standings and bracket were not changed. |
| Profile | FIXED | The rank showed the raw enum ("Rank: GOLD_I"). New `rankLabel` gives "Gold I" (with a test). Row groups. |
| Edit profile, Sports, Settings, e-sports, Safety | PASS | Sub-screen headers with the real parent. Sign out is at the bottom of Profile with a confirm dialog. The spec puts it in Settings: see below. |
| Looking to play | FIXED | Lists are in row groups. Report moved behind the overflow button. Your own posts' invite and close actions sit in the row's white block. |
| Friends | FIXED | Remove and Block were buttons under every friend. They now open from the overflow button. Row groups, secondary Accept. |

## Admin pages

| Page | Verdict | Notes |
|---|---|---|
| Sign in / shell | PASS | Paper sign-in, sidebar 232, top bar 56, orange active bar, locale names written out. |
| Dashboard | FIXED | Eleven equal-weight KPI tiles were decoration. Each number now links to the page where that queue is worked on. |
| Users, Matches, Tournaments, Content (resource console) | FIXED | The filter "Apply" was an orange primary on every list page. It is now secondary: applying a filter is not the page's main action. |
| Moderation | PASS | One primary (submit decision). Typed confirmations. |
| Licences (`/`) | PASS | Table first. Revoke needs a typed confirmation and a reason, and links to the audit entry. |
| Styles | FIXED | `globals.css` had literal 6 px, 22 px, 2 px, 12 px and 32 px values despite its header comment. They are now tokens (`--ek-size-badge*`, `--ek-size-skeleton-bar`, `--ek-radius-skeleton`), mirrored in `design-tokens.ts`. |

## Remaining blockers (need a device, the API or a human)

1. **Device: iPhone SE fold check for Home** (spec 12). Header, ticket and 3 match rows must show above
   667 pt, with the chip row between the section label and the rows. Code estimate: borderline. If it does
   not fit, move the quick-filter chips below the rows.
2. **Device: screenshots in sq and mk at 100% and 200%** for every screen above (spec 13). This covers
   segmented "This week" in mk ("Оваа недела") at 1.4×, stacked MatchRows, and full-width row groups on
   375/390/430 widths.
3. **Device: Android hardware back** through Teams → team detail, Tournaments → detail, and Team matches →
   QR (new `useHardwareBack`).
4. **API: admin match list** does not return `city`/`place`/`format` (`MatchSummary` in
   `apps/admin/src/lib/operations.ts`), so admin can't show them. The admin match and tournament tables
   also show the raw activity slug. This needs the admin endpoint to send these fields (or a name lookup).
5. **Spec deviation to decide (HUMAN):** `MatchRow` line 1 is the match title and the place moves to line 2.
   The spec says venue first. Kept on purpose because many matches have no venue. Confirm or change
   `matchRowProps`.
6. **Spec deviation to decide (HUMAN):** sign out is on Profile (bottom, with a confirm dialog), not at the
   bottom of Settings (spec 6.1).
7. **Copy review (HUMAN):** the new and changed sq/mk strings (squads, team-match empty state, tournament
   empty state) need the native-speaker review that spec 10.4 asks for.
8. Minor, not blocking: Team match cards still use primary `sm` buttons (Accept challenge, Show QR) next to
   the primary "Send challenge". The `Field` error in Match create has no alert icon.
