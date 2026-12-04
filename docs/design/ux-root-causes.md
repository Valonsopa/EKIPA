# UX root causes: problems seen on a real iPhone (sq)

This is a read-only investigation. Evidence: the four iPhone screenshots (`01-home`, `02-explore-empty`,
`03-official-teams-error`, `04-explore-no-results`) and the code on branch `launch-polish`. Line numbers refer to
that branch. Items marked **VERIFY** are strong hypotheses that need one check against the running dev API.

Note: the round blue gear button in every screenshot is the Expo dev-tools launcher, not part of the app.

---

## 1. Content under the status bar

**What the user sees:** the "EKIPA" wordmark (01, 02, 04), the scrolled "Ekipet zyrtare" title (03) and the
"Mbyll" link (02, 04, top right under the battery) are drawn under the clock, signal and battery.

**Root cause:** the app does not handle safe areas at all.

- `apps/mobile/package.json`: there is no `react-native-safe-area-context` dependency. Nothing in `App.tsx` or
  `src/**` uses `SafeAreaView`, `SafeAreaProvider`, `useSafeAreaInsets` or `StatusBar.currentHeight`.
- `App.tsx:141,157,166,308`: the only status-bar handling is `<StatusBar style="light" />` from
  `expo-status-bar`. That sets the text colour only. On iOS the status bar is always transparent and overlays the
  content. On Android (Expo SDK 58 / RN 0.88) edge-to-edge is on by default, so the same thing happens there.
- `App.tsx:139-151` (`authenticatedShell`): the shell is a plain `View` with `flex: 1` (`styles.appShell`, line
  422). `routeContent` (line 424) has no top inset. `BottomNavigation` has no bottom inset.
- Every screen starts its own `ScrollView` with a fixed `paddingTop` of 24 to 28 pt. The status bar area on iPhones
  with a Dynamic Island is about 54 to 59 pt:
  - `App.tsx:431` (welcome, 28), `src/auth/AuthScreen.tsx:420` (28), `src/explore/ExploreScreen.tsx:151` (24),
    `src/explore/VenueSearchScreen.tsx:148` (24), `src/search/PlayerSearchScreen.tsx:390` (24),
    `src/matches/MatchScreen.tsx:686` (24), `src/squads/CasualSquadScreen.tsx:372` (24),
    `src/profile/ProfileScreen.tsx:950` (26), `src/teams/OfficialTeamScreen.tsx:264` (24),
    `src/teams/TeamMatchScreen.tsx:338` (24), `src/tournaments/TournamentScreen.tsx:595` (24, used for both views at
    lines 194 and 310), `src/teams/QrCheckInScreen.tsx:32` (full-screen check-in view, same pattern).
  - The session-loading splash (`App.tsx:154-161`) centres its content, so it is not affected.
- **No sticky header exists.** Each screen's header row (`styles.top`, with wordmark plus a `copy.close` "Mbyll"
  link) is the first child inside the `ScrollView` (for example `OfficialTeamScreen.tsx:180-186`,
  `PlayerSearchScreen.tsx:107-113`, `MatchScreen.tsx:251-256`, `CasualSquadScreen.tsx:154-159`,
  `VenueSearchScreen.tsx:74-79`, `TeamMatchScreen.tsx:261-266`, `TournamentScreen.tsx:195-200, 311-314`,
  `QrCheckInScreen.tsx:33-36`, `AuthScreen.tsx:141-150`). When the user scrolls, the content passes under the
  transparent status bar with nothing behind it (screenshot 03).
- There are no `<Modal>` components in the app. "Close" screens are full routes swapped in `App.tsx`, so they have
  the same problem.
- Bottom edge: `components.tsx:423-433` (`navigation`) uses `paddingBottom: 9` with no inset. On Face ID iPhones the
  home indicator sits on top of the tab labels.
- Also confusing: "Mbyll" appears on tab-root screens (Search, Teams, Matches, Squads) and goes to *Profile*
  (`App.tsx:237, 254, 265, 276`). It is not a real "back" action.

**Fix:**
1. `npx expo install react-native-safe-area-context`. Wrap `App` in `<SafeAreaProvider>` (`App.tsx:37-43`).
2. In `authenticatedShell` (and in the auth and welcome branches), read `useSafeAreaInsets()`. Render a fixed
   status-bar scrim (`View`, height `insets.top`, background `#080D16`, `zIndex` above content) and give
   `routeContent` `paddingTop: insets.top`. Pass `insets.bottom` into `BottomNavigation` as
   `paddingBottom: 9 + insets.bottom`.
3. Add a shared `ScreenHeader` component in `src/theme/` (title, optional back button, optional right action) that
   is rendered *outside* the `ScrollView` so it stays in place. Use it on all the screens listed above and remove
   the wordmark and "Mbyll" from tab-root screens. Keep a back arrow only on sub-screens (venues, teamMatches,
   tournaments, QR check-in), each pointing to its real parent.
4. Add a Jest test that renders the shell with mocked insets (`initialMetrics`) and checks that the top padding
   is at least `insets.top`.

---

## 2. Creating an official team "fails" with "Veprimi me ekipin dështoi. Rifresko dhe provo përsëri."

### What the three fields actually are

`OfficialTeamScreen.tsx:203-205`. All three are placeholder-only inputs with no labels:

| Field on screen | Placeholder (sq) | State | Sent on create? | Server expects |
|---|---|---|---|---|
| "Agan" | `officialTeamName`: "Emri i ekipit" | `name` | yes, `name` | `@NotBlank @Size(min=3,max=100)` (`OfficialTeamCreateRequest.java`), unique among active teams |
| "Loje" | `officialTeamDescription`: "Përshkrimi (opsional)" | `description` | yes, `description` | optional, `@Size(max=500)` |
| "1234567" | `officialTeamInviteUserId`: "ID e lojtarit për ftesë" | `inviteUserId` | **no** | used only by `invite()` (line 128) on an existing team card. The server needs a **UUID** (`OfficialTeamInviteRequest(@NotNull UUID userId)`), so "1234567" would fail with 400 if it were ever used. |

There is **no "game" text field**. The game is `activity`, which comes from the `SportSelector` (lines 193-202). The
user typed a game name into the description field and a number into the invite field, because nothing on screen
says what each field is.

### Why the button does nothing (the real create blocker in screenshot 03)

- `OfficialTeamScreen.tsx:50`: `activity = selectedActivitySlugs[0] ?? ""`. Line 59: the selector only lists
  `activities` that are in `selectedActivitySlugs`.
- `App.tsx:53`: `selectedActivitySlugs` starts as `[]`. It is set only by `ProfileScreen` (`:122` on load, `:354` on
  save, `:456` via `onOfficialTeams`). Entering Teams from the bottom nav (`App.tsx:130`) or from Home
  (`App.tsx:217`) does not set it. If the profile has no activities, the list stays empty.
- Screenshot 03 shows only the "Të gjitha" chip. So `selectedActivitySlugs` is empty, `activity === ""`, and the
  button is **disabled** (`:210`, `disabled={name.trim().length < 3 || !activity}`). `create()` also returns early
  at `:95`. No request is sent. There is no message saying "add a sport to your profile first".
- The disabled button looks almost the same as an enabled one (see section 6). So the user taps, nothing happens,
  and they read the red text that is already on screen as the create error.

### Where the red message really comes from

`copy.officialTeamError` (sq: "Veprimi me ekipin dështoi…") is **never set by `create()`**. `create()`'s catch sets
`copy.officialTeamEligibilityError` (`:104`). `officialTeamError` is set by `load()` (`:85`), `archive` (`:117`),
`invite` (`:133`), `respond` (`:146`), `showRoster` (`:158`) and `removeMember` (`:173`). With no teams on screen,
it must come from **`load()` failing**. `load()` runs `Promise.all([listOfficialTeams, listOfficialTeamInvitations])`
(`:76-79`), so if either call fails, the whole screen fails.

Likely server causes of `load()` failing:

1. **VERIFY (high confidence): `GET /v1/teams/invitations` returns 500 on PostgreSQL.**
   `OfficialTeamInvitationService.list` is `@Transactional(readOnly = true)` (`services/api/.../team/
   OfficialTeamInvitationService.java:95`), but its first line calls `expireDue()` (`:97`), which runs
   `UPDATE official_team_invitations …` (`:191-196`). Spring marks the JDBC connection read-only. The PostgreSQL
   driver then opens the transaction as `READ ONLY`, and the UPDATE fails with "cannot execute UPDATE in a
   read-only transaction". The tests do not catch this: controller tests run on H2
   (`src/test/resources/application-test.yml:3`), which ignores the read-only flag, and no `postgres/*Test` calls
   `/v1/teams/invitations`. This is the only `readOnly` method in the code base that writes.
   *Check:* call `GET /v1/teams/invitations` with a token against the Docker database, or look at the API log for
   the SQL error. *Fix:* change the annotation to `@Transactional`, or move `expireDue()` into a scheduled job or a
   separate write transaction. Also add a PostgreSQL test for this endpoint.
2. `load` is recreated on every keystroke in "Kërko ekipe" (`query` is in the `useCallback` deps at `:90`, and the
   effect at `:92` runs it). A 1-character query returns **400** "Search query must be 2 to 50 characters"
   (`OfficialTeamService.java:98-99`). Typing also uses up the `team-search` limit of 30 per minute
   (`OfficialTeamController.java:44`, which leads to **429**). `onSessionExpired` is a new inline function on every
   `App` render (`App.tsx:277`), which recreates `load` again and triggers more requests.
3. `GET /v1/teams/invitations` has its own limit of 30 per minute (`OfficialTeamController.java:107`), and it is
   called on every reload.

### All the ways a create request can fail (once the button is enabled)

Flow: `OfficialTeamScreen.create` (`:94-108`) → `api.ts:776-785 createOfficialTeam` (`POST /v1/teams`, body
`{activitySlug, name, description}`) → `authorizedRequest` (`api.ts:430-462`) → `OfficialTeamController.create`
(`:48-55`) → `OfficialTeamService.create` (`:47-87`).

| # | Cause | Where | HTTP | `code` in body |
|---|---|---|---|---|
| a | No activity on profile / name too short (client) | `OfficialTeamScreen.tsx:95, 210` | none (button disabled) | none |
| b | Access and refresh token invalid | `api.ts:446-456` | 401, then `SessionExpiredError` | none |
| c | Account suspended or muted | `SanctionEnforcementInterceptor.java:50, 81, 85` | 403 | `ACCOUNT_SUSPENDED` / `ACCOUNT_MUTED` |
| d | More than 3 creates per hour | `OfficialTeamController.java:53` → `UserRateLimitService.java:47` | 429 | none |
| e | Bean validation (`activitySlug` blank or longer than 80, `name` shorter than 3 or longer than 100, `description` longer than 500) | `OfficialTeamCreateRequest.java` | 400 | none |
| f | Activity not on the user's profile | `OfficialTeamService.java:50-52` | 422 | none |
| g | Email not verified | `OfficialTeamService.java:54-56` | 422 | none |
| h | **No team-creator licence and no GOLD_I rank for that activity** (licences are only granted by an admin, `/v1/admin/team-creator-licenses`) | `OfficialTeamService.java:58-60, 295-307` | 422 | none |
| i | Name already taken, or the user already belongs to a team for this activity | `OfficialTeamService.java:81-83` | 409 | none |
| j | Team created, but the follow-up `load()` fails (see the invitations bug above) | `OfficialTeamScreen.tsx:101` (inside the same `try`) | 2xx, then 500 | the user sees the eligibility error even though **the team was created** |

**How the mobile error mapping hides the cause:** every case from c to i is caught at `OfficialTeamScreen.tsx:102-104`
and replaced with one fixed string (`officialTeamEligibilityError`). `errorMessage()` (`src/i18n/errorMessages.ts:136`)
is not even called. Even if it were, cases d to i send no `code`, because they are thrown as
`ResponseStatusException` rather than `ApiException` (the handler at `error/ApiExceptionHandler.java:12-22` only
adds `code` for `ApiException`). `errorMessage` maps known codes only (`MESSAGE_KEYS`, `:67-126`) and falls back to
the generic text for everything else.

**Fix:**
- Server: add `ErrorCode` values and throw `ApiException` for f, g, h and i, for example
  `TEAM_ACTIVITY_NOT_ON_PROFILE`, `ACCOUNT_NOT_VERIFIED`, `TEAM_CREATOR_LICENSE_REQUIRED`, `TEAM_NAME_TAKEN` and
  `TEAM_MEMBERSHIP_EXISTS` (the last one already exists). Add a global `RATE_LIMITED` code for
  `UserRateLimitService` with a `Retry-After` header, and a `VALIDATION_FAILED` problem that lists the field names.
  Update `openapi.yaml` (`ErrorProblem`).
- Server: fix the read-only transaction (`OfficialTeamInvitationService.java:95-97`).
- Mobile: use `errorMessage(caught, copy, copy.officialTeamError)` in every catch block, and add the new codes and
  the sq, mk and en strings. Licence case: "To create an official team you need a creator licence or Gold I rank in
  {sport}. Ask an EKIPA admin for one." Move `await load()` out of the create `try`. Load teams and invitations with
  `Promise.allSettled` so that one failing call does not hide the other.
- Mobile form: add visible labels above each field. Turn "game" into a required sport picker that lists *all* the
  user's profile activities. If there are none, show an inline call to action, "Add a sport to your profile", in
  place of a silently disabled button. Move "ID e lojtarit për ftesë" off the create form and onto each team card's
  invite action, and use player search there instead of a raw UUID. Before the user fills in the form, ask the
  server for their eligibility (verified? licence or Gold I per activity?) and show it, for example by adding
  `canCreateOfficialTeam` to `GET /v1/me` or creating a new `GET /v1/teams/eligibility`.
- Mobile: debounce the team search (around 400 ms, at least 2 characters), drop `query` from `load`'s deps, and
  run the search only on submit.

---

## 3. Search finds nothing ("player" + "Jam i lirë të luaj" + "Duke kërkuar" + "Futboll")

Flow: `PlayerSearchScreen.submitSearch` (`src/search/PlayerSearchScreen.tsx:61-85`) → `searchDiscoveries`
(`api.ts:475-489`, `GET /v1/search?q=player&locale=sq&type=AVAILABILITY&activity=football&mode=INDIVIDUAL_LTP`) →
`SearchController.search` (`search/SearchController.java:29-43`) → `SearchService.search` (`SearchService.java:46-169`).

Root causes, from most to least likely:

1. **"Duke kërkuar lojë" is not a player filter.** It is result type `AVAILABILITY` (`PlayerSearchScreen.tsx:169-173`,
   sq `searchAvailability`). With `type=AVAILABILITY`, only `searchAvailability` runs (`SearchService.java:123-126`).
   It returns **open availability posts** only, not players. The player block (`:97-121`) is skipped. A verified
   player with no open post can never appear.
2. **All filters are combined with AND inside the availability query** (`SearchService.java:223-258`):
   `a.user_id <> viewer` (`:231`, so the user's **own** posts are excluded; if the tester searched while logged in
   as the test player, nothing is found), `status='OPEN' AND expires_at > now` (`:232`; posts expire after at most
   7 days, `AvailabilityService.java:19`), `available_until` not passed (`:233`), visibility PUBLIC or friends
   (`:234-240`), not blocked (`:241`), `activity_slug = football` (`:242`), `mode = INDIVIDUAL_LTP` (`:248`), **and**
   "player" must be a substring of username, display_name, message, activity slug, activity name or platform
   (`:249-256`). For the test player to appear, they need an OPEN, unexpired, public **football** post in **LTP**
   mode, and "player" must be in their username or display name.
3. **The availability-mode chips only affect availability results.** `mode` is ignored for PLAYER, MATCH, TEAM and
   VENUE results (`SearchService.java:97-160`). Selecting "Jam i lirë të luaj" while the type is "Të gjitha" or
   "Lojtarët" silently does nothing. With "Duke kërkuar" selected, it narrows further. The two chip rows look
   independent, but they are not.
4. **The activity filter is pre-selected without the user choosing it in Search.** `PlayerSearchScreen.tsx:53-59`
   copies the *global* `activeSportId` (picked on Home, screenshot 01 shows Futboll) into `activitySlug`. The sport
   the user tapped on Home therefore becomes a hidden search filter. Even with type "Lojtarët", the player query
   then also requires `player_activities.activity_slug = 'football'` (`PlayerSearchService.java:62-67`).
5. Player search requirements (when type is "Të gjitha" or "Lojtarët", `PlayerSearchService.java:44-77`): the email
   must be verified (`:48`), the profile must be PUBLIC or the users must be friends (`:49-56`), they must not be
   blocked, and "player" must be a substring of `username` or `display_name` (`:58-61`, bio is not searched). The
   optional city filter must also match.
6. **There is no seeded test player.** The only dev seed is `services/api/src/main/resources/db/dev-seed/
   R__dev_pilot_venues.sql` (venues only, loaded via `application-dev.yml` `flyway.locations`). Users, profiles,
   activities and availability posts are not seeded. So the "verified test player" was created by hand, and almost
   certainly has no open football LTP post that matches "player".
7. The empty state (`PlayerSearchScreen.tsx:219-221`) is just "Nuk u gjetën rezultate." It does not say which
   filters are active or what to relax.

**Fix:**
- Show the availability-mode chips only when the type is "Duke kërkuar lojë" (or remove them and let the type
  chips carry the mode), so a filter never applies silently.
- Do not inherit the global sport into Search. Start every filter at "Të gjitha", or show the inherited sport as a
  removable "Futboll ×" pill.
- On an empty result, show the active filters, add a "Clear filters" button, and re-run with `type=null`. Show
  "N players match 'player' without these filters" as a suggestion (a cheap second request, or a `relaxedCounts`
  field in the response).
- Add a dev seed `R__dev_pilot_players.sql` (dev profile only): two or three verified public players with
  football and basketball, plus one OPEN `INDIVIDUAL_LTP` football post with a far-future `expires_at` that the
  seed refreshes on each run. This lets testers reproduce the flow.

---

## 4. Inconsistent colours (green vs purple)

There is one global "browsing sport", and it re-skins the whole app:

- `src/theme/sportTheme.tsx:30-40` `SPORT_THEMES`: `all` = purple `#A78BFA`, `football` = green `#4ADE80`,
  basketball = orange, and so on. `esports` is also purple.
- `sportTheme.tsx:47, 61-133`: `activeSportId` lives in a React context and is persisted in SecureStore
  (`ekipa.browsing-sport.v1`). It is changed by **every** `SportSelector` (`ExploreScreen.tsx:80, 88`,
  `PlayerSearchScreen.tsx:196`, `OfficialTeamScreen.tsx:198`, and so on). A filter tap on one screen therefore
  recolours every screen.
- Components that read `activeTheme.accent`: `PrimaryButton` (`components.tsx:79-94`), `BottomNavigation`
  (`components.tsx:291, 309, 315, 321`), `FilterChip` (`PlayerSearchScreen.tsx:371-380`), the search submit button
  (`PlayerSearchScreen.tsx:207`), the Explore bolt and eyebrow (`ExploreScreen.tsx:51, 58`), and loaders
  (`OfficialTeamScreen.tsx:215`).
- The "gradient": `SportThemeBackdrop` (`sportTheme.tsx:220-255`) draws a 10% tint wash and two blurred-looking
  accent circles (`glow` and `glowSecondary`, `:286-303`). That is the purple-to-dark or green-to-dark wash in the
  screenshots. `App.tsx:142` forces `neutral` (purple) for Profile (`App.tsx:206`), welcome (`:309`), auth (`:167`)
  and the splash (`:158`). So Profile is always purple, while its bottom nav follows the sport colour.
- Outside the theme definitions in `sportTheme.tsx`, hard-coded purple `#A78BFA` appears 36 times across 11 files
  and ignores the active theme: `App.tsx` (5),
  `AuthScreen` (6), `ProfileScreen` (8), `PlayerSearchScreen` (5: "Mbyll" `:393`, result type `:421`, username
  `:422`, friend button `:426`, submit fallback `:412`), `MatchScreen` (3), `CasualSquadScreen` (2),
  `OfficialTeamScreen` (2: "Mbyll" `:267`, card actions `:279`), `TournamentScreen` (2), `VenueSearchScreen`,
  `QrCheckInScreen`, `TeamMatchScreen` (1 each). In green mode, these stay purple. In screenshot 04, the "Mbyll"
  link under the battery is purple on a green screen.

Why the screenshots differ: 01 and 04 (5:30) were taken with `activeSportId = football`, so they are green. 02 (5:28)
and 03 (5:29) were taken with `all`, so they are purple. In 03, "Të gjitha" is the only chip, because the user has no
profile activities. It is the same screens in different global states, plus hard-coded purple.

**Fix:** use one brand accent for all chrome (buttons, nav, links, chips, focus) as tokens in `src/theme/tokens.ts`,
and replace every hard-coded `#A78BFA`. Keep sport colour only for sport identity: the `SportBadge`, the
`ActivityCard` left border and icon tint, and team crests. Remove the accent glows from `SportThemeBackdrop`, or
make them brand-only. Make the sport filter local to each screen, not global and persisted.

---

## 5. Chips cut off at the edge in horizontal lists

- `SportSelector` (`src/theme/sportTheme.tsx:175-218`): `ScrollView horizontal`,
  `showsHorizontalScrollIndicator={false}`, `contentContainerStyle` with `paddingRight: 20` only (`:272`). It sits
  inside a parent with `padding: 20`, so the scroll viewport stops 20 pt before the screen edge, and the last
  visible chip is cut off at that invisible line (01: "Basketboll" then a sliver; 02/04: same). It is used in
  Explore, Search, Teams, Matches, Squads, Tournaments and Profile.
- `PlayerSearchScreen.tsx:139-155` (availability modes) and `:157-189` (result types): the same pattern with
  `styles.filters` (`:408`, `gap 8`, no horizontal padding). "Duke kërkua…" is cut in half (02, 04), and the user
  cannot see that "Ndeshjet", "Ekipet" and "Fushat" follow.
- `src/tournaments/BracketView.tsx:64`: horizontal bracket. The indicator is visible there, which is fine.
- None of them has an affordance: no fade, no arrow, no indicator, no "N more" count, no `snapToInterval`.

**Fix:** let the scroll strip bleed to the screen edges (`marginHorizontal: -20` on the ScrollView and
`paddingHorizontal: 20` on the content), so chips are cut by the real screen edge, which people recognise as
scrollable. Add a right-edge fade (a small `LinearGradient` or a semi-transparent overlay `View`). For short sets
(availability modes: 3 items, result types: 7 items), use `flexWrap: "wrap"` rather than scrolling. Make this one
shared `ChipRow` component and use it in all three places.

---

## 6. Disabled buttons look like normal buttons

- `PrimaryButton` (`src/theme/components.tsx:58-119`): `blocked = disabled || loading` (`:81`). The only visual
  change is `styles.disabled = { opacity: 0.52 }` (`:95, :349`). The accent fill, border, icon and dark label stay
  the same. On the near-black background, 52% purple or green still looks like a filled, tappable button
  (03 "Krijo ekip", 02 "Kërko").
- Search submit (`PlayerSearchScreen.tsx:200-216`): the same approach (`opacity: 0.55`, `:413`).
- Local copies with their own rules: `AuthScreen.tsx:397` `ActionButton`, `MatchScreen.tsx:658` (`0.55`),
  `ProfileScreen.tsx:901` `OptionButton` and `:925` `ActionButton` (`0.55`), `CasualSquadScreen.tsx:352` (`0.55`),
  `EsportsPanel.tsx:195` (`0.5`), `AccountSafetyPanel.tsx:214` (`0.5`), `ReportButton.tsx` (`0.5`). Many text-only
  `Pressable` actions (`OfficialTeamScreen.tsx:217-219, 234, 247-248`) have `disabled={busy}` and no visual change
  at all.
- **No pressed state anywhere:** there is no `({ pressed }) =>` style in `src/**` or `App.tsx`, so taps give no
  feedback.
- Loading: `PrimaryButton` shows the spinner and keeps the label. Nothing tells the user *why* a button is disabled.

**Fix:** one `Button` with variants (primary, secondary, destructive, ghost). Disabled state: neutral surface
`#1F2937`, border `#344153`, label `#6B7280`, no accent, plus an optional `disabledReason` text rendered under the
button (for example "Shkruaj të paktën 2 shkronja" or "Shto një sport në profil"). Pressed state: a darker accent
and `transform: [{ scale: 0.98 }]`. Loading: spinner in place of the label, same width. Replace the local copies
listed above.

---

## 7. Other places that show a generic error (and none that show raw text)

The app never renders the server's raw `detail` text, because `ApiError.message` is never displayed. The problem
is the opposite: errors are too generic.

- `errorMessage()` is used only in `AuthScreen`, `EsportsPanel`, `AccountSafetyPanel`, `ReportButton`,
  `QrCheckInScreen`, `TeamMatchScreen` and `TournamentScreen`. Every other screen uses one fixed string for every
  failure:
  - `OfficialTeamScreen.tsx:85, 104, 117, 133, 146, 158, 173`: `officialTeamError` / `officialTeamEligibilityError`
  - `PlayerSearchScreen.tsx:81, 99`: `searchError` / `friendRequestError` (an already-sent or blocked request looks
    like a crash)
  - `MatchScreen.tsx:88` and the others: `matchError`
  - `CasualSquadScreen.tsx:87`: `casualSquadError`
  - `ProfileScreen.tsx:129` and the others: `profileError`
  - `VenueSearchScreen.tsx:52`: `venueSearchError`
  - `TeamAvailabilityPanel.tsx:44`: `teamAvailabilityError`
  - `App.tsx:88-90`: activity catalogue `errorTitle` / `errorBody`
- On the server, 184 `ResponseStatusException` throws send **no `code`**, against 72 `ApiException` throws that do.
  Rate limits (`UserRateLimitService.java:47`), validation 400s and most 404/409/422 responses cannot be translated
  even where `errorMessage()` is used.
- `api.ts:400-410` `errorFrom`: if the content type is JSON but the body is empty or malformed, `response.json()`
  throws a `SyntaxError`, and the screen shows the generic text. Network failures (`fetch` `TypeError`: offline,
  wrong `API_URL` on a phone) are not told apart from server errors anywhere, so there is no "No connection"
  message.

**Fix:** make `errorMessage()` the only path in every catch block. Add client-side mappings by status (`0`/network →
`errorOffline`, `429` → `errorRateLimited` with Retry-After, `5xx` → `errorServer`). Migrate the user-facing
`ResponseStatusException`s to `ApiException` with stable codes, starting with teams, search, friends, matches and
squads.
