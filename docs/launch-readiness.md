# Launch readiness verdict (launch test: Albania, Kosovo, North Macedonia)

> **Update (2026-12-05, later):** Docker Desktop is running again and the full root `npm test` passed with exit code 0: type check, mobile Jest, admin Jest, Android export, 381 server tests (0 failures, 0 skipped) and all 44 PostgreSQL Testcontainers tests on real PostgreSQL. Blocker B2 (full `npm test` not run since the changes) is therefore cleared. The invitation read-only fix, the dev seed and the new match filters are now proven on PostgreSQL. The other blockers and the NOT TESTED flows below are unchanged.

> **Update after the verdict was written (2026-12-05):** a placeholder app icon, Android adaptive icon and splash now exist in `apps/mobile/assets/brand/` and are wired into `app.json` (B1 is partly done: the files exist, but a designed logo and trademark check are still human tasks). `docs/IMPLEMENTATION_STATUS.md` now has a "Launch polish" section (M4 done). The full root `npm test` was re-run: typecheck, mobile Jest (386), admin Jest, Android export and server tests (381 run, 0 failures) all passed, exit code 0, but the 44 PostgreSQL tests were still skipped because Docker Desktop is down. Home on a small phone was re-checked on the emulator after fixing the filter row (`launch-evidence/final/`).

Date: 2026-12-05. Branch: `launch-polish`. Reviewer role: Reality Checker (default status is NEEDS WORK; every claim
below was checked against files or screenshots, not taken from the earlier reports).

## Verdict

**NO-GO today. GO-WITH-CONDITIONS for a small, invited, closed test** once blockers B1 to B6 below are cleared (all of
them are owner actions or one short run of commands, no big code work).

Why not a plain GO:

- The app has **no icon and no splash image** and no store metadata. A build handed to testers today shows the
  default Expo icon. (Checked: `apps/mobile/app.json` has no `icon`, `splash` or `android.adaptiveIcon`; `apps/mobile/assets/`
  holds only the eight leftover photos in `assets/sports/`, which no code uses any more.)
- **The full test command has not been run since the polish work**, because Docker is down. 44 PostgreSQL tests were
  skipped. The production database engine is PostgreSQL, so the most important server tests are exactly the ones that did not run.
- **Sign-up cannot work on a live server** until an email provider is configured (the server answers 503
  `EMAIL_NOT_CONFIGURED`, see `docs/IMPLEMENTATION_STATUS.md`). There is no deployed server, no EAS project, and no Apple or
  Google account in the repository.
- **Evidence is Android emulator only, and mostly from before the last 11 fix commits.** Only Home on a small screen was
  re-captured after fixes ([final/01](launch-evidence/final/01-home-se-sq.png), [final/02](launch-evidence/final/02-home-se-sq-after-fix.png)).
  Fixes for bugs 2 to 6 and 7 to 14 of the evidence README are covered by Jest tests, not by new screenshots.
- `docs/IMPLEMENTATION_STATUS.md` does not mention the launch-polish work at all (0 matches for "launch-polish"; last edited 2026-12-04).

What is genuinely good (seen, not claimed): the visual redesign is real and consistent. Compare the old dark purple
Home, Search and Teams screens ([before/04-home](launch-evidence/before/04-home.png), [before/05-explore](launch-evidence/before/05-explore.png),
[before/07-teams](launch-evidence/before/07-teams.png): slogan hero, purple gradients, full-colour sport photo cards, a
create-team form permanently open, a raw failure line "Veprimi me ekipin deshtoi") with the new light paper design
([after/12-home](launch-evidence/after/12-home-sq-tirana.png), [after/34-search](launch-evidence/after/34-search-default-sq.png),
[after/60-teams](launch-evidence/after/60-teams-tab-sq.png), [after/21-profile](launch-evidence/after/21-profile-sq.png)):
one orange primary per screen, games first on Home, Search that shows results before typing, an empty Teams screen that
says what to do next, readable error text ([after/97](launch-evidence/after/97-signin-wrong-password-en.png): "The email or password is wrong."
with an icon, not a code). Code hygiene is clean (see item 4).

## Checklist against the owner's 6 points

| # | Owner requirement | Status | Evidence | Gaps |
|---|---|---|---|---|
| 1 | Every phone screen and admin page works in sq, mk, en, with safe areas, small and large phone, large text | **PARTIAL** | sq, mk, en captures of Home, Matches, Teams, Search, Profile, Settings: [74](launch-evidence/after/74-settings-mk.png) to [79](launch-evidence/after/79-profile-mk.png), [80](launch-evidence/after/80-settings-en.png) to [85](launch-evidence/after/85-profile-en.png). Safe areas: every screen goes through `Screen`/`ScreenHeader` (no screen file lacks it; `useSafeAreaInsets` is used in Screen, TabBar, Toast, dialogs); status bar and tab bar are clear in every capture I opened. 200% text: [103](launch-evidence/after/103-fontscale2-home-en.png) to [109](launch-evidence/after/109-fontscale2-create-match-scrolled-en.png); [104](launch-evidence/after/104-fontscale2-matches-en.png) is usable but the invitation row is clipped ("You invited @arber_tr t...") and no match fits on the first screen. Small phone 375x667: [110](launch-evidence/after/110-smallscreen-375x667-home-en.png) FAILED the "next match plus three games" rule; after the fix ([final/02](launch-evidence/final/02-home-se-sq-after-fix.png)) the filter chips take one row and one game is fully visible under the ticket. Three games on that fold are NOT proven (only one game was seeded in the test city). | No iPhone. No 200% text or small-phone capture for mk. Only the 5 tab screens were captured in mk; sign-up, create match, match detail, teams and tournaments in mk were not. Admin: only the sign-in screen and a "not an admin" dashboard were seen ([124](launch-evidence/after/124-admin-login-sq.jpg), [126](launch-evidence/after/126-admin-dashboard-no-staff-role-sq.jpg)); no staff page was ever seen in a browser. Expo Go's gear bubble overlaps the "Krijo" header action in the small-screen capture (environment, but it hides how a real build looks). |
| 2 | Every action has loading, success and error state with a clear message, no raw error codes | **PARTIAL** | Errors: validation ([05](launch-evidence/after/05-signup-validation-empty-sq.png), [30](launch-evidence/after/30-create-match-validation-sq.png), [50](launch-evidence/after/50-report-no-reason-error-sq.png)), wrong password ([97](launch-evidence/after/97-signin-wrong-password-en.png)), wrong code ([10](launch-evidence/after/10-verify-wrong-code-sq.png)), offline on 5 screens with retry that recovers ([115](launch-evidence/after/115-offline-matches-en.png) to [120](launch-evidence/after/120-online-recovered-home-en.png)). Code: one `describeError` mapping; `OfficialTeamScreen.tsx` maps `TEAM_CREATOR_LICENCE_REQUIRED` (server: `OfficialTeamService.java:60` and the eligibility reasons at `:124`) to a plain explanation (`EligibilityExplanation`, line 315). Success states: toasts and banners seen in [24](launch-evidence/after/24-profile-sports-saved-sq.png), [31a](launch-evidence/after/31a-match-created-success-sq.png), [51](launch-evidence/after/51-report-sent-sq.png). | **Loading states were never seen** (API too fast; README marks NOT TESTED). The licence-refusal path was only code-reviewed and unit-tested, never shown on a screen with a real licence flow. A few success messages were judged awkward in sq (e.g. "Grafiku i shoqerise u perditesua"; reworded in `ca9b6a8`, not re-captured). |
| 3 | Sign up, verify, sign in, sign out, reset, profile, search, availability, invite, create and join match, teams, check-in, results, ratings, disputes, tournaments, reports, blocking, account deletion work end to end | **PARTIAL (about 70% shown working)** | PASS on screen: sign up, verify (dev code), sign in, sign out, password reset, profile edit and sports, search, venue search, post availability, friends, invite to a match, create, join, leave and cancel a match, report, block and unblock, casual squads, account deletion ([88](launch-evidence/after/88-delete-account-confirm-en.png) to [127](launch-evidence/after/127-account-deleted-final-state-en.png)), session persistence, language persistence. | **NOT exercised on a device:** creating an official team, team matches, QR check-in and the camera permission, tournament create/detail/bracket/standings, results, ratings, disputes, admin staff screens, cancel-deletion, Steam link, casual squad join/leave/close, loading skeletons. These are server-tested (H2) but have no screen evidence, and the PostgreSQL versions of the tests did not run. Check-in, results, ratings and disputes are the heart of the product's promise and are the least seen. |
| 4 | No crashes, no console errors, no TypeScript `any`, `npm test` passes | **PARTIAL** | My greps over `apps/mobile/src`, `App.tsx` and `apps/admin/src`: `any` as a type: **0 matches**. `console.log/error/warn/debug` in app code (tests excluded): **0**. `TODO/FIXME/HACK`: **0** (one match is the test that forbids them). Hard-coded hex colours outside `theme/tokens.ts` and the admin `tokens.css` / `design-tokens.ts`: **0**. Hard-coded secrets: **0** (only test fixtures). Reported results (not re-run by me): 381 server tests (H2), 386 mobile and 136 admin Jest tests, typecheck and Android export pass. | **`npm test` as defined in AGENTS.md has not passed in full**: 44 PostgreSQL Testcontainers tests were skipped. No crash or red-box was seen in the emulator run, but the run was short and Expo Go only (a release build was never started). Console output of the app during the emulator run was not captured. `npm audit --omit=dev` still lists 3 moderate transitive advisories (status doc). |
| 5 | App name, icon, splash and store metadata ready | **NOT READY** | Name `EKIPA`, slug `ekipa`, scheme, version `0.1.0`, `app.ekipa.mobile` for iOS and Android, camera permission text, `usesNonExemptEncryption: false`, EAS `preview` (internal APK) and `production` profiles with remote credentials, and an `app.config.ts` that refuses release builds without an https API address. | **Icon: missing. Splash: missing** (no `icon`/`splash` keys, no `expo-splash-screen` plugin, no image files; the in-app splash is only a wordmark on paper). The Expo default icon would ship. `assets/sports/*.jpg` are unused leftovers from the old design with no recorded licence or source (brand spec says photos need a written licence); delete them or document them. Bundle ids are marked PROPOSED and are permanent after first upload. Store listing texts (sq, mk, en), screenshots, privacy policy URL, data-safety answers: **none exist** (`docs/runbooks/app-store-submission.md` lists them as things the owner must provide). No iOS device or build was ever tried. |
| 6 | `docs/launch-readiness.md` lists what was checked, with screenshots, and anything still open | **DONE (this file)** | See sections below and [launch-evidence/README.md](launch-evidence/README.md). | The status doc (`docs/IMPLEMENTATION_STATUS.md`) must be updated to match (see issue M4). |

## Remaining issues

### Blockers (do not give the app to testers before these are done)

- **B1. No app icon, no splash image.** Create real brand assets (1024x1024 icon, Android adaptive foreground and background, splash), reference them in `app.json`. A designed logo and a trademark check are human tasks.
- **B2. The full automatic test run has not passed since the changes.** Fix Docker Desktop, then run `npm test` (commands below). The 44 PostgreSQL tests include concurrency and rating tests (AC-07, AC-14) that the H2 tests only approximate. Until they pass the server is unproven on the engine it will run on.
- **B3. Sign-up cannot succeed on a real server without an email provider** (503 `EMAIL_NOT_CONFIGURED`). Also password reset. Either configure a real provider or, for a closed test only, the logging provider (which writes codes and addresses to the server log; see api-security-review O7) with a clear decision by the owner.
- **B4. No deployed server, EAS project, Apple or Google account.** Testers cannot install anything. For Android a preview APK from EAS is enough for a closed test; iOS needs an Apple Developer account and TestFlight.
- **B5. No iPhone has ever run this app.** Half of the Albanian, Kosovar and Macedonian audience may use iPhones (and safe areas, back navigation, keyboard and the camera permission behave differently). Run at least the sign-up, Home, create match and QR camera flows on one real iPhone before inviting iOS testers, or restrict the test to Android and say so.
- **B6. The core competition flows were never seen working in the app**: official team creation, team match, QR check-in, results, ratings, disputes, tournaments. Either run them once on the emulator with a seeded super admin and licence (`docs/runbooks/super-admin-bootstrap.md`, `docs/runbooks/dev-seed-accounts.md`), or switch those entry points off for the first test and say so in the test brief.

### Major

- **M1. sq and mk copy has had no native-speaker review.** The i18n audit and the finish-gate review both list this as HUMAN. Several strings were reworded this week and not re-read by a native speaker. Macedonian capitals and long words were never captured at 200%.
- **M2. Fixes made after the evidence run are not visually verified.** Commits `0d350a5` through `4e16856` (roster for non-owners, join refusal action, clipped badge, Find players back arrow and tab bar, filter-empty Home, tournament organiser row, venue empty state, password cleared between flows, optional markers) are covered by unit tests only. Re-run the emulator walkthrough for bugs 2 to 6, 9, 10, 13 and 18 of the evidence README and add screenshots to `docs/launch-evidence/final/`.
- **M3. The small-phone Home rule is not proven.** [final/02](launch-evidence/final/02-home-se-sq-after-fix.png) shows the ticket plus one full game, with only one game in the seeded city, so "three games tonight" cannot be judged. Seed three games for one city and capture again on 375x667.
- **M4. `docs/IMPLEMENTATION_STATUS.md` is stale.** It still says "Mobile sport-theme redesign" and does not list the launch-polish work (design system, i18n audit, accessibility audit, API security fixes F2, F3, admin staff-only sign-in, roster visibility change). Update it and tick only what its tests prove (AGENTS.md rule).
- **M5. Accessibility conformance is NOT DETERMINED** ([accessibility-audit.md](design/accessibility-audit.md)): nothing was heard in TalkBack, VoiceOver or NVDA. Do not publish a conformance claim. Do a 15-minute TalkBack pass on sign-in, Home and Matches.
- **M6. The admin site was never seen with a staff account.** No staff page (users, moderation, licences, tournaments) was opened in a browser during evidence. Admin staff screens are Jest-tested only (136 tests).
- **M7. The roster-visibility change (`a575fa5`) widens what strangers can read.** Any signed-in player who can see an open match can now read its roster. This was a deliberate fix for the "players are there but nobody listed" bug, but it is a privacy decision. The owner should confirm it (the API security review text now describes it as intended; check the privacy policy says so).
- **M8. Admin match and tournament tables show raw activity slugs and no city or place** (finish-gate remaining blocker 4; needs the admin endpoint to return those fields).

### Minor

- Loading skeletons and success toasts never seen on screen; toasts overlap the content right under the header (evidence bug 15).
- At 200% text the Matches top fills the first screen with invitations and filters ([104](launch-evidence/after/104-fontscale2-matches-en.png)).
- Sign-out sits on Profile, not at the bottom of Settings as the spec says; the match row shows the title before the venue (both flagged HUMAN decisions in the finish-gate review).
- Team match cards still use `sm` primary buttons next to the main primary; match-create chip field error has no alert icon.
- Accounts left behind in the dev data are test-only (`qa_evidence`, `qa_unverified`); do not load the dev seed in production.
- API security review lists 8 accepted Low and Info items (request body size limit at the proxy, refresh token reuse detection, report 404/201 difference, deletion leaves placeholder on upcoming team rosters, forgot-password timing, logging provider writes codes, exception cause logging). None blocks a closed test; O1 (Caddy body limit) is a one-line proxy setting worth doing.
- Dependency advisories: 3 moderate transitive `minimatch` under Expo tooling, fix needs a breaking downgrade.
- Android hardware back on Verify (reached from sign-in) may exit the app on older builds; reportedly fixed in `205036a`, not re-captured.

## What the owner must decide or do themself

1. Fix Docker Desktop (start the Docker engine, check `docker version`), then run the full test command.
2. Choose hosting, a domain and managed PostgreSQL; fill `infra/.env` from `infra/.env.example`; deploy using `docs/runbooks/deploy.md`. Never commit the file.
3. Choose and connect an email provider (and SMS if phone sign-in is wanted), or consciously accept the logging provider on a private test server.
4. Create the Expo account and EAS project (`npx eas-cli init` in `apps/mobile`), set `EXPO_PUBLIC_API_URL` (https) per EAS environment and `EAS_PROJECT_ID`. Create Google Play and Apple Developer accounts and upload service account and App Store Connect keys to EAS (never to the repository).
5. Confirm or change the bundle identifier `app.ekipa.mobile` before the first upload (permanent afterwards).
6. Commission a designed logo, app icon and splash, and run a trademark check for "EKIPA" in Albania, Kosovo and North Macedonia.
7. Have native speakers review the sq and mk strings (`packages/i18n`), especially new and changed ones, and the spec 10.2 key moments.
8. Write the privacy policy and publish its URL; fill in store listing texts and data-safety answers in sq, mk and en; take store screenshots from a release build, not Expo Go.
9. Seed a SUPER_ADMIN and a moderator (database insert per the runbook) so the admin site and team creator licences can be tested; create at least two test teams.
10. Decide the product questions listed in the finish-gate review (sign-out location, match row order) and M7 (roster visibility).
11. Run or approve an iPhone test (B5). Decide whether the first test is Android only.
12. Rotate any secret that was ever pasted into chat or a file; secrets belong in environment variables (`docs/runbooks/rotate-secrets.md`).

## Commands to re-verify

From the project root (Java 21, Maven and Node 24 on PATH; start Docker Desktop first):

```
docker version
npm test
```

`npm test` must exit 0 with no skipped PostgreSQL tests (look for the Testcontainers warning in the Maven output; it must be absent). Quick partial checks while Docker is down:

```
npm run typecheck --workspaces --if-present
npm test --workspace @ekipa/mobile
npm test --workspace @ekipa/admin
npm run export:android --workspace @ekipa/mobile
mvn -B -f services/api/pom.xml verify
```

Hygiene greps (each should print nothing):

```
grep -rnE ": any\b|as any\b|<any>" apps/mobile/src apps/admin/src
grep -rnE "console\.(log|error|warn|debug)" apps/mobile/src apps/admin/src --include=*.ts --include=*.tsx --exclude-dir=__tests__
grep -rnE "TODO|FIXME" apps services/api/src/main --include=*.ts --include=*.tsx --include=*.java --exclude-dir=node_modules --exclude-dir=__tests__
```

Assets check (must show an `icon` and `splash`/adaptive icon after B1): `grep -nE "icon|splash|adaptiveIcon" apps/mobile/app.json`.

Device re-test list: re-run the evidence walkthrough on Android and on one iPhone in sq and mk, at 100% and 200% text, on a 375x667 and a large phone, and add the pictures to `docs/launch-evidence/final/`. Include the NOT TESTED rows of [launch-evidence/README.md](launch-evidence/README.md).

## How this verdict was made

Screenshots opened and judged: before 04, 05, 07; after 12, 21, 34, 60, 97, 104; final 01, 02 (compared before and after for Home, Search, Teams, Profile, sign-in, Matches at 200%). The remaining captures were read through the README table, which I did not re-validate one by one. Code checked: `app.json`, `app.config.ts`, `eas.json`, `apps/mobile/assets`, `OfficialTeamScreen.tsx`, server `OfficialTeamService`, `ErrorCode`, Screen coverage, Button and ChipRow files, the grep set above, `IMPLEMENTATION_STATUS.md` and the app-store runbook. I did not run the test suites or a device myself.
