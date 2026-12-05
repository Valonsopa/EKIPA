# Launch evidence: end-to-end walkthrough (2026-12-05)

Branch `launch-polish`. Tester: QA agent, no app code changed. Screenshots are in [`after/`](after/).
Spec used for design review: `docs/design/brand-and-ui.md`.

## Environment and caveats (read first)

- Dev API on `http://localhost:8080` (in-memory H2, dev profile, seeded). Android emulator Pixel_6 (1080x2400, 420 dpi) running the app inside Expo Go from Metro. **No iOS device or simulator was tested.** Admin site was run with `next dev` on port 3000 against the same API.
- Languages: sq first for all flows, then mk and en for Home, Matches, Search, Teams, Profile and settings. Later flows (sign-out, sign-in errors, reset, account deletion, offline, 200% text, small screen) were run in en after the language switch; they are labelled `-en`.
- Test accounts created: `qa_evidence@dev.ekipa.test` (verified, now scheduled for deletion, see 127) and `qa_unverified@dev.ekipa.test` (created through the API to test the unverified sign-in). Both are test-only values on the local dev database. State left behind: one match, one availability post, one casual squad, one report against `drilon_pr`, one friendship with `arber_tr`, one pending request from `klea_tr`.
- **Environment artifacts, not app bugs:** (a) the Expo Go "Tools" bubble (gear icon) sits in the top-right corner and overlaps the header action ("Create") in many screenshots and swallows taps there; (b) the Android keyboard floating toolbar (mic, backspace, check, emoji, menu) appears on the left whenever a text field is focused (for example 06, 08, 31-create-match-stale-title-error-ime-sq). Neither exists in a release build.
- Animations were turned off in the emulator during testing (UI dump reliability) and set back to 1 afterwards. `font_scale`, `wm size` and `wm density` were reset to defaults.
- Loading states: the local API answers in milliseconds, so skeleton or spinner states were never visible long enough to capture. Marked NOT TESTED.
- Offline: Wi-Fi toggling does not affect the app (traffic goes through `adb reverse`). Instead the `adb reverse tcp:8080` tunnel was removed to make the API unreachable, then restored (115 to 119, recovery 120).
- Screenshots 115 to 119 and 120 to 123 were reviewed. Screenshots 80, 82, 83, 84, 86, 106, 107 and 111 were captured but not individually inspected pixel by pixel; they were taken to document the state and the flow worked (taps landed on the expected screens).

## Result summary

Flows: PASS means the flow completed and the screen matches the spec; "PASS (with bugs)" means it works but has numbered bugs below.

| Flow | State | Result | Screenshots |
|---|---|---|---|
| Welcome | sq, mk, en, language switch | PASS | [01](after/01-welcome.png) [02](after/02-welcome-sq.png) [03](after/03-welcome-mk.png) [94](after/94-after-signout-welcome-en.png) |
| Sign up | empty, validation errors, filled, submit | PASS (bug 7) | [04](after/04-signup-empty-sq.png) [05](after/05-signup-validation-empty-sq.png) [06](after/06-signup-filled-keyboard-sq.png) [07](after/07-signup-after-submit-sq.png) |
| Verify email | dev code, wrong code, resend with cooldown, success, city sheet | PASS | [08](after/08-verify-code-keyboard-sq.png) [09](after/09-verify-resend-sq.png) [10](after/10-verify-wrong-code-sq.png) [11](after/11-after-verify-sq.png) |
| Sign in | empty submit, wrong password, unverified account, success | PASS (bugs 7, 19, 20) | [95](after/95-signin-empty-en.png) [96](after/96-signin-empty-submit-en.png) [96b](after/96b-signin-filled-stale-errors-en.png) [97](after/97-signin-wrong-password-en.png) [98](after/98-signin-unverified-en.png) [102](after/102-signin-success-home-en.png) |
| Forgot / reset password | request code, dev code shown, new password, success banner | PASS (bug 18) | [99](after/99-forgot-password-en.png) [100](after/100-forgot-code-sent-en.png) [101](after/101-reset-result-en.png) |
| Session | persists after app relaunch; language persists | PASS | [62](after/62-app-relaunch-session-persisted-sq.png) [86](after/86-relaunch-language-persisted-en.png) |
| Sign out | confirm dialog, result | PASS | [92](after/92-profile-bottom-signout-en.png) [93](after/93-signout-confirm-en.png) [94](after/94-after-signout-welcome-en.png) |
| Home | seeded matches (Tirana, Prishtina, Skopje), next-match ticket, scrolled, no city chosen | PASS (bugs 1, 10) | [11](after/11-after-verify-sq.png) [12](after/12-home-sq-tirana.png) [13](after/13-home-sq-tirana-scrolled.png) [26](after/26-home-next-match-ticket-sq.png) [121](after/121-home-prishtina-en.png) [122](after/122-home-skopje-en.png) |
| Home | empty state | FAIL for filtered-empty (bug 6); full empty state NOT TESTED (every seeded city has matches) | [123](after/123-home-tonight-filter-empty-en.png) |
| Matches | list, this week, sport filter, empty filter result, clear filters | PASS | [14](after/14-matches-list-sq.png) [15](after/15-matches-thisweek-sq.png) [16](after/16-matches-filter-basketball-sq.png) [17](after/17-matches-filter-tennis-sq.png) [18](after/18-matches-after-clear-filters-sq.png) |
| Match detail | open match, joined, owner view | PASS (bugs 2, 3) | [19](after/19-match-detail-sq.png) [25](after/25-match-joined-sq.png) [32b](after/32b-match-created-owner-view-sq.png) |
| Join | missing sport error, then join after adding sport | PASS (bug 8) | [20](after/20-match-join-result-sq.png) [25](after/25-match-joined-sq.png) |
| Leave | confirm dialog, result | PASS | [27](after/27-match-leave-confirm-sq.png) [28](after/28-match-left-sq.png) |
| Create match | empty form, validation errors, stale error, success, owner view, cancel confirm | PASS (bug 7). Players-count out-of-range error NOT TESTED | [29](after/29-create-match-empty-sq.png) [30](after/30-create-match-validation-sq.png) [31](after/31-create-match-stale-title-error-ime-sq.png) [31a](after/31a-match-created-success-sq.png) [32](after/32-create-match-form-bottom-sq.png) [33](after/33-match-cancel-confirm-sq.png) |
| Invite friend to match | list, section, sent | PASS (bug 14) | [58](after/58-match-invite-friends-sq.png) [58b](after/58b-match-invite-section-sq.png) [59](after/59-match-invite-sent-sq.png) |
| Search | default, query "a", seeded name, no results with clear actions | PASS (bug 9) | [34](after/34-search-default-sq.png) [35](after/35-search-default-scrolled-sq.png) [36](after/36-search-query-a-sq.png) [37](after/37-search-query-drilon-sq.png) [38](after/38-search-no-results-sq.png) |
| Venue search | form, results, scrolled, Home shortcut (Tirana, no venues seeded) | PASS (bug 23) | [39](after/39-search-venues-sq.png) [40](after/40-search-venues-results-sq.png) [41](after/41-search-venues-results-scrolled-sq.png) [69](after/69-venues-tirana-sq.png) |
| Looking to play | form, posted, scrolled | PASS | [42](after/42-availability-list-empty-sq.png) [43](after/43-availability-posted-sq.png) [43b](after/43b-availability-posted-scrolled-sq.png) |
| Friends | empty, find players, request sent, with data, accept | PASS (bugs 5, 12) | [44](after/44-friends-empty-sq.png) [45](after/45-find-players-sq.png) [46](after/46-search-player-drilon-sq.png) [47](after/47-friend-request-sent-sq.png) [52](after/52-friends-with-data-sq.png) [53](after/53-friend-accepted-sq.png) |
| Report a user | form, no reason error, sent, listed in Account safety | PASS (bug 16) | [48](after/48-player-more-menu-sq.png) [49](after/49-player-report-form-bottom-sq.png) [50](after/50-report-no-reason-error-sq.png) [51](after/51-report-sent-sq.png) [87](after/87-account-safety-en.png) |
| Block / unblock | menu, confirm dialog, blocked list, unblock | PASS | [54](after/54-friend-more-menu-sq.png) [55](after/55-block-confirm-sq.png) [56](after/56-blocked-list-sq.png) [57](after/57-unblocked-sq.png) |
| Casual squads | list, form, created | PASS (bug 13). Join, leave and close NOT TESTED | [66](after/66-casual-squads-sq.png) [67](after/67-casual-squad-form-scrolled-sq.png) [68](after/68-casual-squad-created-sq.png) [68b](after/68b-casual-squad-created-scrolled-sq.png) |
| Teams tab | empty state, shortcuts | PASS | [60](after/60-teams-tab-sq.png) [105](after/105-fontscale2-teams-en.png) |
| Official team | not-eligible explanation | PASS | [61](after/61-official-team-not-eligible-sq.png) |
| Official team | grant creator licence, create team, invite player by name | **NOT TESTED**. Needs a SUPER_ADMIN. That role only exists through a database insert (`docs/runbooks/super-admin-bootstrap.md`) and the dev DB is an in-memory H2 inside the running Maven process, so it could not be reached without restarting the API, which was out of scope | none |
| Team matches | empty state | PASS | [91](after/91-team-matches-en.png) |
| Team match, QR check-in | create challenge, lock rosters, QR check-in, camera permission | **NOT TESTED** (needs two official teams) | none |
| Tournaments | list and organizer form, create with empty name | PASS (bug 4) | [63](after/63-tournaments-list-sq.png) [64](after/64-tournaments-create-form-bottom-sq.png) [65](after/65-tournament-create-empty-name-sq.png) |
| Tournaments | create success, detail, bracket, standings, results, ratings, disputes | **NOT TESTED** (no tournaments or teams in the seed, no licence) | none |
| Profile | view, my sports, save sports | PASS (bug 11) | [21](after/21-profile-sq.png) [22](after/22-profile-sports-sq.png) [23](after/23-profile-sports-selected-sq.png) [24](after/24-profile-sports-saved-sq.png) |
| Profile edit | form, empty name error, save | PASS (bug 24) | [70](after/70-profile-edit-sq.png) [71](after/71-profile-edit-empty-name-sq.png) [72](after/72-profile-saved-sq.png) |
| Settings | language switch (sq, mk, en), visibility | PASS | [73](after/73-settings-sq.png) [74](after/74-settings-mk.png) [80](after/80-settings-en.png) |
| Esports | Steam not linked, FACEIT unavailable explanation | PASS. "Link Steam" opens an external page and was NOT TESTED | [90](after/90-esports-en.png) |
| Account deletion | wrong password, confirm dialog, final state (scheduled for 30 days, "Cancel deletion" shown) | PASS. Cancel deletion and sign-in during the grace period NOT TESTED | [88](after/88-delete-account-confirm-en.png) [89](after/89-delete-wrong-password-en.png) [127](after/127-account-deleted-final-state-en.png) |
| mk captures | Home, Matches, Teams, Search, Profile, settings | PASS (text fits, no missing strings seen) | [74](after/74-settings-mk.png) [75](after/75-home-mk.png) [76](after/76-matches-mk.png) [77](after/77-teams-mk.png) [78](after/78-search-mk.png) [79](after/79-profile-mk.png) |
| en captures | Home, Matches, Teams, Search, Profile, settings | PASS | [80](after/80-settings-en.png) [81](after/81-home-en.png) [82](after/82-matches-en.png) [83](after/83-teams-en.png) [84](after/84-search-en.png) [85](after/85-profile-en.png) |
| Error state (API unreachable) | Matches, Home, Search, Teams, Profile; retry after reconnect | PASS: clear message and "Try again"; recovers (bug 21 is cosmetic) | [115](after/115-offline-matches-en.png) [116](after/116-offline-home-en.png) [117](after/117-offline-search-en.png) [118](after/118-offline-teams-en.png) [119](after/119-offline-profile-en.png) [120](after/120-online-recovered-home-en.png) |
| Loading states | skeletons or spinners | **NOT TESTED** (API too fast) | none |
| Text size 200% | Home, Matches, Teams, Search, Profile, create-match form, tab bar | PASS (layout reflows, tab bar fits) with bug 17 | [103](after/103-fontscale2-home-en.png) [104](after/104-fontscale2-matches-en.png) [105](after/105-fontscale2-teams-en.png) [106](after/106-fontscale2-search-en.png) [107](after/107-fontscale2-profile-en.png) [108](after/108-fontscale2-create-match-en.png) [109](after/109-fontscale2-create-match-scrolled-en.png) |
| Small screen 375x667 dp (iPhone SE size; `wm size 750x1334` plus `wm density 320`, because 750x1334 at the default 420 dpi is only 286 dp wide) | Home, Matches, create-match form | **FAIL on Home** (bug 1); Matches and form PASS | [110](after/110-smallscreen-375x667-home-en.png) [111](after/111-smallscreen-375x667-matches-en.png) [112](after/112-smallscreen-375x667-create-match-en.png) [113](after/113-smallscreen-375x667-create-match-scrolled-en.png) |
| Status bar and safe area | every screen reviewed | PASS: header sits below the status bar, never scrolls (profile 92 confirms), nothing in the bottom-right 72x72 area except the Expo Go bubble at the top right (environment) | all |
| Admin site | sign-in screen, sign-in with a player account, dashboard | Sign-in PASS; staff screens **NOT TESTED** (no seeded staff or moderator account; none can be created without DB access) | [124](after/124-admin-login-sq.jpg) [125](after/125-admin-player-account-signed-in-sq.jpg) [126](after/126-admin-dashboard-no-staff-role-sq.jpg) |

## Bug list

Severity: High blocks a launch flow; Medium is visible to many users or breaks a stated rule; Low is polish. No High bugs were found. Repro steps are for the Android emulator in sq unless stated.

1. **Medium: Home fails the "next match plus three games tonight" rule on iPhone SE size.** Home, signed in with a next match, 375x667 dp: only the ticket and one row (plus a cut-off second) fit above the tab bar. Spec: "Someone on an iPhone SE must see their next match plus three games tonight without scrolling" (brand-and-ui.md, rule 4). The "Your next match" label, tall ticket (Directions plus Share) and "Tonight" header with filter chips use the space. Screenshot: [110](after/110-smallscreen-375x667-home-en.png). Compare [12](after/12-home-sq-tirana.png) on the tall Pixel_6 screen where it passes.
2. **Medium: match detail says players are there but lists nobody for non-owners.** Open a seeded match you do not own: header shows "LOJTARET (2/10)" but the list says no players yet ("Ende s'ka lojtare. Ndaje lidhjen."). The participants request returns 404 for non-owners; the owner view lists correctly. After joining, your own row is also missing. Screenshots: [19](after/19-match-detail-sq.png), [25](after/25-match-joined-sq.png), owner view [32b](after/32b-match-created-owner-view-sq.png).
3. **Medium (sq only): "JE BRENDA" (you're in) badge is clipped to "JE" with an empty green box.** Join a match, look at the Matches list row and the match detail. mk ("ВНАТРЕ СИ", 76) and en ("YOU'RE IN", 81) are fine. Not every render is broken ([25](after/25-match-joined-sq.png) is correct). Screenshots: [26](after/26-home-next-match-ticket-sq.png), [27](after/27-match-leave-confirm-sq.png), [33](after/33-match-cancel-confirm-sq.png), [59](after/59-match-invite-sent-sq.png), [62](after/62-app-relaunch-session-persisted-sq.png).
4. **Medium: the tournament organizer form (orange primary button) is shown to every user, including ones without a creator licence, with no reason why it may fail.** Teams, Tournaments, any account. Brand rule: say why a control is unavailable. Chip copy is also awkward ("Grupe: 1", "Kalojne nga secili grup: 1"). Screenshots: [63](after/63-tournaments-list-sq.png), [64](after/64-tournaments-create-form-bottom-sq.png), [65](after/65-tournament-create-empty-name-sq.png).
5. **Medium: Friends then "Gjej lojtare" opens a Search screen with no back arrow and no tab bar.** Profile, Friends, Find players. Hardware back works on Android; on iOS this would be a dead end. Screenshot: [45](after/45-find-players-sq.png).
6. **Medium: Home "Tonight" section disappears silently when a sport filter has no match.** Home, city Skopje, tap Basketball in the Tonight chips: the list is replaced by nothing (no empty message, header still says "All (1)"). Brand rule: a screen with nothing to show says what to do next. Screenshot: [123](after/123-home-tonight-filter-empty-en.png).
7. **Low/Medium: validation errors stay after the field has been corrected, until the next submit.** Sign-up (06), create-match title (31 stale title error: title is valid but error still shown), sign-in (96b: email valid, error still shown). Screenshots: [06](after/06-signup-filled-keyboard-sq.png), [31](after/31-create-match-stale-title-error-ime-sq.png), [96b](after/96b-signin-filled-stale-errors-en.png).
8. **Low/Medium: join error "Shto fillimisht kete sport te profili yt." has no action.** Join a match in a sport not on your profile. No button or link to add the sport; the user must find Profile, My sports. Screenshot: [20](after/20-match-join-result-sq.png).
9. **Low: no-results copy shows doubled guillemets.** Search "zzzzqq" or venue search: message and button read `««zzzzqq»»`, "Hiq ««zzzzqq»»". Screenshots: [38](after/38-search-no-results-sq.png), [39](after/39-search-venues-sq.png).
10. **Low: Home title with no city chosen reads "SONTE NE ZGJIDH QYTETIN".** "Choose city" is used as if it were a city name. Screenshot: [11](after/11-after-verify-sq.png).
11. **Low: the sports save button reads "Ruaj aktivitetet" (save activities), not sports.** Screenshot: [22](after/22-profile-sports-sq.png).
12. **Low: friends terminology is inconsistent in sq** ("Miqte" title, "shoke / Shoket e mi" in sections and empty state) and the toast "Grafiku i shoqerise u perditesua." (friendship graph updated) reads technical. Screenshots: [53](after/53-friend-accepted-sq.png), [56](after/56-blocked-list-sq.png).
13. **Low: casual squad description label has a doubled marker, "Pershkrimi (opsional) (opsionale)".** Screenshots: [66](after/66-casual-squads-sq.png), [68b](after/68b-casual-squad-created-scrolled-sq.png).
14. **Low: status badge "FTESA U DERGUA." is an uppercase sentence with a full stop.** Brand rule: never uppercase sentences. Screenshot: [59](after/59-match-invite-sent-sq.png).
15. **Low: toasts cover content directly under the header** (profile name, match title) while visible. May be acceptable as a transient overlay. Screenshots: [24](after/24-profile-sports-saved-sq.png), [28](after/28-match-left-sq.png), [72](after/72-profile-saved-sq.png).
16. **Low: the "..." action on a Search player row opens the report form directly, with no menu.** Block is only reachable from Friends. Screenshot: [48](after/48-player-more-menu-sq.png).
17. **Low: at 200% text the invitation row is cut off** ("You invited @arber_tr t...") on Matches, hiding the match name. Screenshot: [104](after/104-fontscale2-matches-en.png). The top of Matches also fills the first screen with invitations and filters, so no match is visible without scrolling.
18. **Low/Medium (privacy hygiene): the New password field in the reset flow came pre-filled** (18 dots) after the same session had typed a password on the Sign in screen. Repro: type a password on Sign in with an unverified account, back, Forgot password, request code. The field already contains a value. Screenshot: [100](after/100-forgot-code-sent-en.png). Could not confirm the source of the value beyond this sequence.
19. **Low: Android hardware back on "Verify your email" (reached through sign-in with an unverified account) leaves the app** instead of returning to Sign in. The header arrow ("Back to Sign in") works. Seen once, 10:41; no screenshot of the launcher is kept.
20. **Low: text composition on Verify: the full stop wraps alone onto the next line** ("...@dev.ekipa.test" / ". Enter it here."). Screenshot: [98](after/98-signin-unverified-en.png).
21. **Low: with the API unreachable, Home shows two identical full-size error blocks (Tonight and This week) and the next-match ticket disappears.** One error with one retry would be calmer. Screenshot: [116](after/116-offline-home-en.png).
22. **Low: the admin site lets a non-staff player complete sign-in and shows the full navigation**, then every page shows "This account is not an admin". The server refuses the data correctly (no leak seen), but sign-in could reject up front. Screenshots: [125](after/125-admin-player-account-signed-in-sq.jpg), [126](after/126-admin-dashboard-no-staff-role-sq.jpg).
23. **Low: venue search with no result shows only "Nuk u gjet asnje fushe per keto filtra."** with no action (clear filter or change city) and no venues are seeded for Tirana. Screenshot: [69](after/69-venues-tirana-sq.png).
24. **Low: profile city is empty after sign-up although a city was chosen on the Home sheet.** The Edit profile screen shows no city selected ([70](after/70-profile-edit-sq.png)); after saving Tirana the profile shows "@qa_evidence · Tirana" ([85](after/85-profile-en.png)). The Home choice appears to be local only.

## Environment issues, not counted as bugs

- Expo Go Tools bubble over the top-right header action (and tapping there opens the Expo menu): see 103, 104, 116.
- Android keyboard floating toolbar overlay: 06, 08, 31.
- The dev profile shows the verification and reset code on screen ("Kodi per testim", "Test code"). Confirm this is disabled in production configuration; it was not checked here.

## What I would re-test after fixes

Bugs 1, 2, 3, 4, 5, 6 on the Android emulator and on a real iOS device, plus the NOT TESTED rows once a seeded super admin, creator licence, teams and a tournament exist.

## Second pass: flows that were "not tested" (5 December 2026, Android emulator, API on H2, admin on a local dev server)

Set-up: the dev seed now has one development super admin (`admin_dev@dev.ekipa.test`, same password as the other seed accounts, see `docs/runbooks/dev-seed-accounts.md`). Teams, rosters, matches and tournaments were created through the app screens where a screen exists and through the API for the multi-account steps (the emulator has one signed-in user at a time).

| Flow | Result |
|---|---|
| Admin: sign in as super admin, grant a team-creator licence (Klea, football) | Worked after fixing bug A below. Licence row shows "Aktive", "Pa afat" (no end date). |
| Phone: Klea opens Teams, "Create an official team" | Form shows only football (the one sport she may create for), labelled fields with helper text. Team created ("FC Karposh Test", status Pending, she is Owner). Screenshot: [10](final/10-official-team-created-en.png). |
| Team rosters: invite and accept (API) | Four invitations sent and accepted without error. |
| Phone: Team matches, challenge accepted by the other captain | "Confirmed - rosters locked", venue, message, locked roster with check-in state. Screenshot: [11](final/11-team-match-confirmed-en.png). |
| QR check-in: player shows code | QR with countdown ("Expires in 109 s") and "New code". Screenshot: [12](final/12-qr-check-in-en.png). |
| QR check-in: captain scans (API, the emulator has no camera) | First scan 200; the same code again 409 `CHECK_IN_TOKEN_USED`; a player from the other team 403 `NOT_MATCH_PARTICIPANT`. The app has messages for all of these codes. |
| Tournament: create, register two teams, start, submit 3-1 on the phone | Bracket and "Score 3-1 waits for confirmation" shown. An organiser who also plays cannot confirm: the app says so in plain words ("You play for one of the teams..."). With a neutral referee the result was confirmed: champion shown, ratings 1016 / 984. Screenshot: [13](final/13-tournament-completed-en.png). |
| Tournament dispute: submit 2-0, other captain disputes (API), organiser reviews and resolves on the phone | Worked after fixing bug C (the organiser could not see what was disputed). Resolved 1-2: champion changed, ratings 999 / 1001. Screenshots: [14](final/14-dispute-review-en.png), [15](final/15-dispute-resolved-en.png). |
| Admin pages: dashboard, users, tournaments (open detail), moderation (open a report) | All load and work. Dashboard counts matched what was created (1 active tournament, 1 open dispute). No console errors except the expected 401 on the sign-in page and the 400 from bug A. |

Bugs found in this pass (all fixed on `launch-polish`, each with a test where code logic was involved):

- **A. High: a team-creator licence with no end date could never be granted.** The admin form sends `expiresAt: null`; the admin route rejected `null` with "Enter a valid user ID, activity, and reason". Fixed in `apps/admin/src/app/api/admin/licenses/route.ts`, test added.
- **B. Medium: sport names on team screens were always Albanian** ("Futboll" on an English screen). The screens used the name stored with the team instead of the localized sport list. Fixed, test added.
- **C. Medium: the organiser deciding a score dispute could not see the disputed score or the reason.** Both are now shown ("Submitted score: 2-0", "Reason for the dispute: ..."), in sq, mk and en.
- **D. Low/Medium: admin table action buttons collapsed to one letter per line** ("Hap" shown as H / a / p) in the tournaments, users and licences tables on narrow windows, and words broke mid-word ("Ngacmi/m"). Fixed in `globals.css`.

Still open after this pass (not fixed):

- The "Confirm result" button is shown to an organiser who plays for one of the two teams; pressing it gives a clear message but the button could be hidden or disabled with the reason.
- The server returns the sport name in Albanian whatever `Accept-Language` says on team endpoints (the app no longer depends on it).
- Group-stage tournaments, tournaments with more than two teams, referee assignment from a phone other than the organiser's, and a real camera scan were not exercised on a device. Server tests cover the group and bracket logic.
- The admin sign-in page logs two expected 401 responses to the console while it checks for an existing session.
