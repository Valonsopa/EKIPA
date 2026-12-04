# EKIPA mobile — persona cognitive walkthrough

Date: 2026-12-04. Branch: `launch-polish`. Scope: `apps/mobile` (Expo) plus strings in `packages/i18n/src/index.ts`.
Method: I read the screen code and strings and checked them against four real-device screenshots (iPhone, sq): `01-home`, `02-explore-empty`, `03-official-teams-error`, `04-explore-no-results`.

> This is a qualitative simulation, not statistical evidence. Treat each finding as a strong hypothesis to confirm with 5–8 real pilot users per persona.

Path shorthand: `App.tsx` = `apps/mobile/App.tsx`; `X.tsx` = `apps/mobile/src/<feature>/X.tsx`; `i18n:N` = `packages/i18n/src/index.ts` line N (sq block; mk is offset by +494, en by +988).

Personas:
- **Arben** (24, Prishtina, sq): wants a 5v5 football game tonight, has 15 minutes, has never used the app. Anxious about wasting time, decides quickly.
- **Elena** (21, Skopje, mk/Cyrillic): plays basketball and some CS2, uses an iPhone SE (375×667). Secure, but has little patience for small screens.
- **Driton** (28, Tirana, sq): team captain who wants to create an official team and register it for a tournament. Researches thoroughly, needs proof that the app is legitimate.

---

## Top 15 blockers (ranked)

| # | Severity | Finding | Who | Evidence |
|---|---|---|---|---|
| 1 | **Blocker** | **Casual matches have no location, venue or city.** You can't tell whether a match is in Prishtina, Tirana or Skopje, and you can't set one when creating. There is also no city filter on the match list. | Arben, Elena | `api.ts:141-160` (Match type has no location), `api.ts:614-620` (only `activity`/`q` params), `MatchScreen.tsx:336-376` (create form) |
| 2 | **Blocker** | **You can't create a match "tonight at 21:00".** Start time is only "in 1 hour" or "in 24 hours". Capacity is 2/5/10 with a default of 5, so a "5v5" created with defaults holds 5 players, not 10. | Arben, Elena | `MatchScreen.tsx:45-47,64-65,355-376` |
| 3 | **Blocker** | **Sign-up fails with a generic error because the rules are hidden.** Password needs 12+ characters, and usernames must match `^[A-Za-z0-9_]{3,30}$` (no Cyrillic, no ë/ç). A duplicate email or username returns 409. All of these show "Nuk u krye veprimi. Kontrollo të dhënat…" | Elena, Arben | `RegistrationRequest.java:11-12`, `AuthService.java:96`, `AuthScreen.tsx:66`, `i18n:424` |
| 4 | **Blocker** | **A new captain can't create an official team.** The server needs a Gold I rank or an admin-granted "team creator license". Rank only comes from verified tournament results, which need an official team. The app never explains how to get a license. | Driton | `OfficialTeamService.java:58-60`, `OfficialTeamScreen.tsx:104`, `i18n:131` |
| 5 | **Blocker** | **Team invites and referee assignment ask for a raw user ID (UUID).** The app never shows anyone's ID, only @username. Driton can't add his players or a referee. | Driton | `OfficialTeamScreen.tsx:54,123-128,205`, `TeamMatchScreen.tsx:209`, `TournamentScreen.tsx:565`, `i18n:125,188` |
| 6 | **Blocker** | **If you leave the verify step, you're locked out.** Login with an unverified email returns 403, which shows the generic auth error. There is no "resend code" button and no way back to the verify screen. | All | `AuthService.java:305-306`, `AuthScreen.tsx:72-83,86-99` |
| 7 | **Major** | **Home has slogans, not games.** No "tonight near you", no open spots, no upcoming matches. The activity cards, the 5v5/6v6/7v7 chips and the filter icon look tappable but go nowhere useful. | Arben | `ExploreScreen.tsx:57-96` (filter icon at `:74` is not pressable; card press at `:88` only re-filters itself), screenshot 01 |
| 8 | **Major** | **Explore shows nothing until you type at least 2 characters.** The Search button looks disabled and nothing says why. You can't browse "all open football games". Free text such as "player" returns nothing (screenshot 04). | Arben, Elena | `PlayerSearchScreen.tsx:61-67,200-209`, screenshots 02/04 |
| 9 | **Major** | **Match, squad and team screens depend on activities saved in your profile.** With none saved, Matches says "Choose an activity on your profile", the sport selector shows only "Të gjitha", and Create team is silently disabled (screenshot 03). | All | `MatchScreen.tsx:228-230,318-319`, `CasualSquadScreen.tsx:178-179`, `OfficialTeamScreen.tsx:59,193-212`, `App.tsx:203` |
| 10 | **Major** | **No safe-area handling anywhere.** Headers and the "Mbyll" (Close) button sit under the iOS status bar ("Ekipet zyrtare" overlaps the clock in screenshot 03; "Mbyll" is ghosted top-right in 02/04). | All, worst on SE | `App.tsx:139-151` (no SafeAreaView); grep finds no `SafeArea`/`insets` in `src` |
| 11 | **Major** | **Most text fields have a placeholder only, no visible label.** Once filled in, you can't tell which field is which (screenshot 03: "Agan / Loje / 1234567"). Many fields also have no `accessibilityLabel`. | All | `AuthScreen.tsx:175-294`, `OfficialTeamScreen.tsx:203-213`, `ProfileScreen.tsx:461-482,585-611` (full list below) |
| 12 | **Major** | **Errors are generic outside a few screens.** Matches, squads, teams, profile, search and login all show "refresh and try again" text even for validation problems. The `errorMessage()` code mapping is used in only 7 places. | All | `MatchScreen.tsx:88,102,125,162,187,210`, `CasualSquadScreen.tsx:87-135`, `OfficialTeamScreen.tsx:85-173`, `AuthScreen.tsx:80,95,129` |
| 13 | **Major** | **The top-right corner does different things.** On every other screen it is "Mbyll" (Close). On Profile it is "Dil nga llogaria" (Sign out), and it signs you out immediately with no confirmation. "Close" also goes to Profile, not back. | All | `ProfileScreen.tsx:408-412,370-385`, `App.tsx:237,254,265,276` |
| 14 | **Major** | **Blocking only works on people already in your friends list.** Search results and match cards offer Report, but not Block. | Elena | `ProfileScreen.tsx:866` (only `blockUser` call site), `PlayerSearchScreen.tsx:324-330`, `MatchScreen.tsx:463-470` |
| 15 | **Minor** | **The copy assumes North Macedonia.** Footer says "EKIPA • Maqedonia e Veriut", every time is labelled "(ora e Shkupit)", the catalog error mentions "API-n", the generic busy label says "Duke ngarkuar aktivitetet…" (shown when saving a profile), and raw enums (`OPEN`, `OWNER`, `CAPTAIN`, rank codes) appear on screen. | Arben, Driton | `i18n:390,426,428,432`; `ProfileScreen.tsx:514,544,642`; `OfficialTeamScreen.tsx:228` |

**Taps from opening the app to joining a 5v5 tonight (Arben, fresh install, happy path):** about **12 taps, 4 text fields (around 50 characters), and one trip to the email app**:
1. Krijo llogari
2. Fill username, display name, email and password (4 fields)
3. Tick the age box
4. Krijo llogari (submit)
5. Switch to email, copy the code, enter it
6. Verifiko dhe hyr
7. App lands on **Profile**, not Home (`App.tsx:172`)
8. Scroll, tap Futboll, tap Ruaj aktivitetet. Optional for joining, but the match screens need it.
9. Tap the Ndeshjet tab
10. Scroll past the whole create form
11. Read the match cards. They have no place and no format.
12. Tap Bashkohu

Realistically this takes 4–6 minutes with no certainty the game is in Prishtina. If no match exists, Arben can't create a correct one at all (see #1 and #2). **Verdict: he does not complete the goal within 15 minutes with confidence.**

---

## Persona verdicts

| | Arben | Elena | Driton |
|---|---|---|---|
| Five-second test: what is it? | Partly ("Gjej lojën tënde" = find your game) | Partly | Yes |
| Is it for me? | Unclear. Footer says North Macedonia, times say Skopje | Yes | Unclear |
| What do I do? | Unclear. "Eksploro" leads to an empty form | Unclear | "Ekipet" tab, then a confusing form |
| Confidence / Clarity / Relevance (1–10) | 3 / 4 / 2 | 5 / 4 / 4 | 3 / 3 / 3 |
| Would act? | No. Can't see where games are | Maybe, if sign-up succeeds | No. Blocked by license and user IDs |
| Moment almost left | Explore screen with a disabled Kërko and nothing listed | Generic sign-up error after typing a Cyrillic username | "licencë zyrtare" error with no path forward |

---

## Per-screen findings

### 1. Welcome, before sign-in (`App.tsx:306-412`)
- **Sees:** EKIPA wordmark, a small "SQ MK EN" switch, the slogan, Hyr / Krijo llogari, and the activity catalog.
- **Expects:** to browse games before committing to an account.
- **Stuck:** Activity cards aren't tappable (`App.tsx:401-405`, no `onPress`), and you can't browse as a guest.
- Language buttons are tiny: about 24pt tall with 11pt text (`App.tsx:446-448`), below the 44pt touch minimum. They show codes, not names.
- A catalog failure shows "Kontrollo lidhjen me API-n" (`i18n:428`), which is developer jargon.
- Footer "Maqedonia e Veriut" (`i18n:432`) makes Arben (Kosovo) and Driton (Albania) feel the app isn't for them.

### 2. Sign up (`AuthScreen.tsx:252-343`)
- **Placeholder-only fields:** username, display name, email, password (`:254-294`). None has an `accessibilityLabel`.
- **Hidden rules:**
  - Password must be 12+ characters.
  - Username must be ASCII letters, digits or underscore, 3–30 characters (`RegistrationRequest.java:11-12`).
  - Neither rule is shown, and both fail with the generic `authError` (`:66` falls back because the server sends no code).
- **Elena** types "елена_ск" as username and gets "Акцијата не успеа. Провери ги податоците…" with no hint about which field is wrong.
- **Taken username or email** (409, `AuthService.java:96`) shows the same generic text.
- The age checkbox is good, but there are no terms or privacy links at sign-up.

### 3. Verify email (`AuthScreen.tsx:167-246`)
- The code field's only cue is the placeholder "000000" (`:198`). Its purpose comes from the description above it.
- **No resend code. No change-email option.** A wrong or expired code shows the generic `authError` (`:95`).
- Tapping "Mbyll" loses the flow. Signing in later returns 403 (`AuthService.java:305`), which again shows the generic error (`:80`). The account is stranded.
- A successful verify logs you in and opens **Profile**, not Home (`App.tsx:172`).

### 4. Sign in (`AuthScreen.tsx:72-84`)
- Every failure looks the same (`:80` ignores the error): wrong password, unverified, rate-limited (`TOO_MANY_ATTEMPTS` is mapped but not used here), network down.
- The email and password fields are placeholder-only.

### 5. Password reset (`AuthScreen.tsx:101-133`)
- Reasonable two-step flow.
- The reset screen repeats the email field as placeholder-only (`:175-184`).
- The new password has no rule hint (12+ characters).
- A failed reset shows the generic `authError` (`:129`).

### 6. Sign out (`ProfileScreen.tsx:370-385,408-412`)
- It sits top-right, exactly where every other screen puts "Mbyll", and has **no confirmation**. Accidental sign-outs are likely.

### 7. Home (`ExploreScreen.tsx`, screenshot 01)
- **Sees:** slogan card, a big "Eksploro" button, sport chips, one big Futboll photo card, four shortcut buttons.
- **Expects:** "Games tonight near Prishtina — 3 spots left — Join".
- **Gets:** nothing live. No matches, open spots, venues or friends. The only data on screen is the static catalog.
- The filter icon (`:74`) and the 5v5/6v6/7v7 chips look tappable and aren't.
- The headline area repeats itself ("Kërko aktivitete, lojtarë dhe postime aktive për lojë" also appears as the Explore subtitle).
- The sport chip you pick here (for example Futboll) is **saved globally** (`sportTheme.tsx:91-117`) and quietly pre-filters Explore, Matches, Squads and Teams later (screenshot 04 shows Futboll carried over).
- Tab naming: the "Kryefaqja" tab opens `explore`, while the "Eksploro" tab opens the search screen (`App.tsx:126-132`).

### 8. Explore / player search (`PlayerSearchScreen.tsx`, screenshots 02/04)
- **Defaults:** query empty, city empty, mode "Të gjitha", type "Të gjitha", activity = the global sport. The default state shows **no results** because nothing loads until you type 2+ characters (`:61-67`).
- The Kërko button is disabled (dim) with no explanation (`:200-209`).
- Search is a free-text match, so "futboll sot" or "player" returns "Nuk u gjetën rezultate" (screenshot 04).
- Nothing suggests what to try instead or offers a way to clear filters.
- **No date or time filter** ("tonight"). The city field is free text, so "Prishtinë", "Prishtina" and "Priština" won't all match.
- The last chip in the result-type row is cut off ("Duke kërkua…").
- On an SE, the 7 control rows push the results below the fold.
- **Placeholder-only:** the search and city inputs (`:116-137`). The chip rows do have labels.
- The friend-request busy label shows "Duke ngarkuar aktivitetet…" (`:311`).
- A MATCH result's "Hap ndeshjet" button opens the Matches screen filtered by title text (`:318`), not the match itself.
- "Mbyll" goes to Profile (`App.tsx:237`).

### 9. Venue search (`VenueSearchScreen.tsx`)
- Loads venues automatically: the best default behaviour in the app.
- Inputs are placeholder-only (`:83-99`).
- Error text is generic (`:52`).
- Venues are a dead end: no "games at this venue" link and no way to create a match here, because matches have no venue field.

### 10. Post availability / looking to play (`ProfileScreen.tsx:554-686`)
- It is buried deep in Profile, below the profile edit form, language, visibility and activity ranks. Arben would never find it from Home.
- The mode chips "Jam i lirë të luaj" / "Kërkoj lojtarë" are clear.
- The message and platform fields are placeholder-only (`:585,606`).
- Start times are only Now / +1h / +24h, in a 2-hour window.
- A posted item shows its raw status (`OPEN`) (`:642`).
- Success and error messages render at the **bottom of the very long scroll** (`:894-896`), so the user doesn't see feedback after tapping Publish.

### 11. Invite (matches and availability)
- **Match invites:** only the owner sees "Fto mikun: {name}". It shows one button per friend for each match (`MatchScreen.tsx:513-531`). With 10 friends that is 10 full-width buttons on every card.
- **No invite by link or share sheet.** In this region, games are organised in WhatsApp/Viber groups, so a share link is the expected path.
- Availability invites live in Profile (`ProfileScreen.tsx:669-686,720-736`).

### 12. Create and join a casual match (`MatchScreen.tsx`)
- **Order:** the screen shows invitations, then the **create form**, then the list (`:316-421`). A joiner (Arben) scrolls past a full form to reach the games.
- **Create:**
  - The activity chip label is "Filtro sipas aktivitetit" (`:322`), which says filter but means pick.
  - Title and description are placeholder-only (`:336-354`).
  - Start is +1h or +24h only.
  - Capacity is 2/5/10, default 5 (`:45-46,64-65`).
  - No location, no format (5v5), no price, no skill level.
  - A title under 3 characters is reported with `matchError`, "Ndeshja nuk u përditësua. Rifresko…" (`:161-163`). That is a validation problem presented as a server failure.
- **List cards:**
  - They show status, X/Y spots, title, sport, @owner, and the time "(ora e Shkupit)".
  - **No place.** No distance. No city filter.
  - The refresh link is labelled "Provo përsëri" (Retry) even when nothing failed (`:398-400`).
- **Join:** "Bashkohu" at the bottom of the card (`:609-614`). Success says "Pjesëmarrja u përditësua" ("Participation updated") rather than "You're in — see you at 21:00".
- Waitlist and offer flows exist and are labelled clearly (`:574-621`).

### 13. Casual squads (`CasualSquadScreen.tsx`)
- It overlaps with matches in purpose, and nothing explains the difference to a new user.
- Capacities are 3/5/7/11 (`:33`), different from matches (2/5/10).
- It needs saved profile activities (`:178-179`).
- The name, description and search fields are placeholder-only (`:211,221,262`).
- All errors are `casualSquadError` (`:87-135`).
- The Albanian strings use the English word "casual" (`i18n:96-97`, "Skuadrat casual").

### 14. Official teams (`OfficialTeamScreen.tsx`, screenshot 03)
- **Header overlaps the status bar.**
- The sport selector shows only "Të gjitha" because the profile has no saved activities. As a result, Create team is disabled (`:210`) with no reason shown.
- **Three unlabeled fields stacked as one form** (`:203-205`): name, description, and "ID e lojtarit për ftesë" (player ID to invite). In the screenshot the user typed "1234567" there, probably guessing it was a phone or licence number.
- The invite field belongs on a team card, not in the create form.
- A load failure shows "Veprimi me ekipin dështoi" ("The team action failed", `:85`) on first open, before the user has done anything.
- **Every** create failure shows the eligibility text "…licencë zyrtare" (`:104`). The real cause could be a missing activity, an unverified email, or (for nearly everyone) **no Gold I rank or licence** (`OfficialTeamService.java:58-60`). The app offers no path to get a licence.
- Roster rows show raw roles ("OWNER", "CAPTAIN", "MEMBER") (`:228`).
- The invitation card shows the inviter without "@" (`:245`).
- Pressables have no `accessibilityRole` (`:183,217-219,234,247-248`).

### 15. Team matches (`TeamMatchScreen.tsx`)
- Start time is +2h or "tomorrow, same time" only (`:24,295-298`).
- Location is optional free text (`:305`).
- Referee assignment asks for a "Referee user ID" (`:209`), which is unusable.
- It does use `errorMessage()` with specific codes, which is good (`:76,94`).

### 16. Check-in by QR (`QrCheckInScreen.tsx`)
- Clear hints and a countdown. The camera permission request is handled (`:167-178`).
- The manual token fallback is placeholder-only (`:191`) but has a label for screen readers.
- Errors are specific (`:74,145`).
- This is one of the better-built flows. Its only problem is that you can't reach it unless you already have an official team.

### 17. Results and disputes (`TournamentScreen.tsx:480-570`, `MatchScreen.tsx:533-561`)
- **Casual result:** free text "Rezultati informativ" (`MatchScreen.tsx:539-551`). Only the owner can enter it, and it has no effect on rating. That is fine, but it isn't explained.
- **Tournament fixtures:**
  - The score fields "Golat e vendasve/mysafirëve" (home/away goals) are placeholder-only (`:486,495`). Saying "goals" for CS2 or basketball is wrong.
  - The dispute reason is placeholder-only (`:547`).
  - The referee is entered by ID (`:565`).
  - Error codes are mapped well (`:110`).

### 18. Ratings (`ProfileScreen.tsx:535-549`)
- Shows `rankCode` raw, or "Pa rank" (unranked).
- Doesn't explain how to earn a rank. For Driton this is the Gold I gate on team creation.
- There is no peer or player rating after casual games, so the main trust signal for strangers is missing.

### 19. Tournaments (`TournamentScreen.tsx`)
- **The list starts with "Organizo një turne"** (create a tournament, `:320-385`) before the actual tournaments.
- Tournament cards show name, status, team count and organiser, but **no date, venue, entry deadline or max teams** (`:400-414`).
- **Register:** buttons appear only for teams you own or captain in the same sport (`:185-189,215-223`). Otherwise the registration card is empty with no explanation ("you need an official football team").
- The organiser can "Close registration and run the draw" (`:224-228`) with no confirmation.

### 20. Reports (`ReportButton.tsx`)
- A Report link on search results, match cards and teams.
- The reason chips are clear. The details field is labelled for screen readers.
- Error codes are mapped (`:41`). The thank-you text is honest about what happens next (`i18n` `reportSent`).
- **Good.**

### 21. Blocking (`ProfileScreen.tsx:205-214,866`)
- Only reachable from your friends list.
- **You can't block a stranger** from search, a match roster or an invitation. Women such as Elena, using a public matchmaking app, need to block strangers first.

### 22. Account deletion (`AccountSafetyPanel.tsx:179-205`)
- Needs the password. The body text explains the grace period and anonymisation.
- **No confirm dialog** and no stated number of days.
- The password field is placeholder-only but labelled for screen readers.
- It sits at the very bottom of Profile.
- Errors are generic, `deleteAccountError` "Kërkesa nuk u krye." (`:102`), although `PASSWORD_CONFIRMATION_FAILED` is mapped in `errorMessages.ts`.

### 23. Profile (`ProfileScreen.tsx`)
- One screen of about 1000 lines holds: identity card, 4 navigation links, edit form, language, visibility, Save, activities and a second Save, ranks, Esports (Steam/FACEIT), availability posting and matching, invitations, friends, requests, blocked users, safety, moderation and deletion.
- **Two separate Save buttons** (`:514,533`).
- Display name, city and bio are placeholder-only with no `accessibilityLabel` (`:461-482`). After editing you can't tell which field is the city.
- Feedback shows at the bottom (`:894-896`).
- Saving shows "Duke ngarkuar aktivitetet…" ("Loading activities…").
- Because sign-in and app relaunch both open Profile (`App.tsx:104,172`), this dense screen is effectively the real home.

### 24. Language switch (`App.tsx:313-336`, `ProfileScreen.tsx:484-494`)
- Works instantly and is saved on the device (`App.tsx:62-69`).
- It defaults from the device locale, and anything other than sq or mk falls back to **en** (`locale.ts:11-23`). Elena's iPhone set to English opens in English.
- Codes "SQ/MK/EN" are shown instead of "Shqip / Македонски / English". The names exist in `languageNames` but are used only as the a11y label (`App.tsx:319`).
- The mk translation is complete and natural, with no Latin leftovers found apart from brand names.

---

## Placeholder-only inputs (no visible label)

| Screen | Fields |
|---|---|
| `AuthScreen.tsx` | `:175` email (reset), `:193` code "000000", `:205` new password, `:254` username, `:263` display name, `:273` email, `:285` password. None of these has an `accessibilityLabel`. |
| `PlayerSearchScreen.tsx` | `:116` query, `:127` city |
| `VenueSearchScreen.tsx` | `:83` name/address, `:91` city |
| `MatchScreen.tsx` | `:336` title, `:345` description, `:402` match search, `:539` result |
| `CasualSquadScreen.tsx` | `:211` name, `:221` description, `:262` search |
| `OfficialTeamScreen.tsx` | `:203` name, `:204` description, `:205` invite user ID, `:213` search. None has an `accessibilityLabel`. |
| `ProfileScreen.tsx` | `:461` display name, `:468` city, `:475` bio, `:585` availability message, `:606` platform. None has an `accessibilityLabel`. |
| `TeamMatchScreen.tsx` | `:209` referee ID, `:305` location, `:306` message |
| `TournamentScreen.tsx` | `:325` name, `:486` home score, `:495` away score, `:547` dispute reason, `:565` referee ID |
| `AccountSafetyPanel.tsx` / `ReportButton.tsx` / `QrCheckInScreen.tsx` | appeal (`:145`), delete password (`:192`), report details (`:86`), manual QR token (`:191`) |

## Default filter values

| Screen | Defaults | Empty by default? |
|---|---|---|
| Explore/search | query "", city "", mode all, type all, activity = global sport | **Yes.** Nothing loads until you type 2+ characters (`PlayerSearchScreen.tsx:61-67`). |
| Venues | query "", city "", activity = global sport (if valid) | No. It auto-loads page 0 (`VenueSearchScreen.tsx:60-63`). |
| Matches | activity filter = global sport only if it's among your saved profile activities, otherwise all | No, but there is no city filter, so the list mixes all three countries. |
| Squads / Teams | same rule as Matches | Teams: the list loads, but create is disabled with no saved activities. |
| Home sport chip | "all", then whatever you last tapped, saved to SecureStore | It changes the other screens without telling you. |

## Generic error messages (no server code mapping)

- `AuthScreen.tsx:80,95,129`: `authError`
- `AuthScreen.tsx:66,111`: mapped, but the server sends no codes for register validation or conflicts
- `MatchScreen.tsx`: all failures, plus local validation, show `matchError`
- `CasualSquadScreen.tsx`: `casualSquadError`
- `OfficialTeamScreen.tsx`: `officialTeamError`, plus one catch-all eligibility text
- `PlayerSearchScreen.tsx:81,99`
- `ProfileScreen.tsx`: `profileError`, `socialError`, `availabilityError`
- `VenueSearchScreen.tsx:52`
- `App.tsx:384-385`: `errorTitle`/`errorBody` ("API")
- **Mapped correctly:** TeamMatch, QR, Tournament, Report, Esports, AccountSafety (partly)

---

## Recommendations (prioritised)

**Quick wins (under 1 day)**
1. Add `SafeAreaView` / `useSafeAreaInsets` to the shell (`App.tsx:139`). Fixes #10.
2. Put a visible label above every input, and keep the placeholder as an example. Add `accessibilityLabel` where missing. Fixes #11.
3. Show the sign-up rules inline ("12+ characters", "Latin letters, digits, _"). Add server codes `EMAIL_TAKEN`, `USERNAME_TAKEN`, `WEAK_PASSWORD`, `EMAIL_NOT_VERIFIED` and `INVALID_CREDENTIALS`, and map them. Fixes #3 and #6 (LIFT: Anxiety).
4. On a 403 at login, switch to the verify screen and add "Send new code". Fixes #6.
5. Swap sign-out with a confirm dialog and move it to the bottom of Profile. Make "Mbyll" go back, not to Profile. Fixes #13.
6. Translate the raw enums. Replace `loading` with a neutral "Duke ruajtur…" (saving). Remove "API" from user text. Change the footer to "Shqipëri • Kosovë • Maqedoni e Veriut". Fixes #15.
7. Default match capacity to 10 for football and add 6/8/12/14 options. Fixes part of #2.

**Major improvements (days)**
8. Add `city` and `venueId`/`location` to matches (migration, API, OpenAPI, UI), plus a city filter. Fixes #1.
9. Add a date and time picker ("Sot 21:00"). Fixes #2.
10. Replace the Home hero with live content: "Sonte në {city}: N ndeshje, M vende të lira", a list of 3 cards with Join buttons, and an "Organizo ndeshje" call to action. Fixes #7 (Fogg: Prompt, Cialdini: Social proof).
11. Make Explore load an "upcoming open matches" list without a query. Show an empty state with "clear filters". Fixes #8.
12. Ask for sports right after verification as a one-tap onboarding step, then land on Home. Fixes #9.
13. Invite and referee by @username search, not ID. Fixes #5.
14. Add Block next to Report everywhere. Fixes #14.

**Strategic**
15. Rethink the team-creation gate. Allow unverified "community" teams, or add an in-app licence request with clear criteria and status. Fixes #4.
16. Add WhatsApp/Viber share links for matches and squads (Cialdini: Unity, Reciprocity).
17. Split Profile into Profile, "Unë dua të luaj" (availability) and Settings (language, safety, deletion).
18. Put list-first, create-second ordering on Matches, Squads and Tournaments. Show date, venue and deadline on tournament cards.
