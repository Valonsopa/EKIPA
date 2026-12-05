# Localization audit: sq, mk, en

Scope: every phone-app screen and shared component (`apps/mobile`), every admin page (`apps/admin`), and the copy in
`packages/i18n`. Branch `launch-polish`. Rules checked against `docs/design/brand-and-ui.md` sections 3 (typography)
and 10 (voice). Items marked **HUMAN** need a native speaker and are not ticked off by tests.

## 1. Result at a glance

| # | Check | Result |
|---|---|---|
| 1 | No hard-coded user-facing text | Clean before and after. The phone-app detector was widened (object properties such as `{ label: "…" }`, `show()` and `toast.show()` calls) and an equivalent detector was added for the admin site. No violations found. |
| 2 | Key parity, empty and untranslated values | Parity was already green for the phone copy only. It now covers all three copy sets (app, admin moderation, admin operations) and also fails on: sq equal to en, mk without Cyrillic, mk equal to sq or en, Cyrillic in sq, stray whitespace, "(s)" hacks, wrong quotation marks, missing One/Other plural pairs. One real defect found and fixed (admin sq used English quotes, now «…»). Language-neutral strings sit on an explicit, explained allow-list of 14 entries. |
| 3 | Long words | Fixed in 7 components (see section 3). Pseudo-localized render tests added for `TabBar` and `MatchRow`. |
| 4 | Plurals | 7 counted messages were a single string ("{n} players" shown for 1). All now have One/Other forms through `plural()` / `pluralCategory` (mk `one` = n%10 = 1 and n%100 ≠ 11). |
| 5 | Dates, times, numbers | The phone app was already on Intl with 24-hour times. Admin used `dateStyle: "medium"` with a bare language tag, which gives a 12-hour clock in sq ("9:00 m.d.") and "во 21:00" in mk. Fixed. Added `formatPrice`. |
| 6 | Fonts | All five bundled weights cover every character used in sq, mk and en copy, checked by parsing the TTFs (test). No glyph gap. One line-height defect fixed (section 5). |
| 7 | Language switch | Switch, persistence and `html lang` were already correct. Added: `Accept-Language` on every phone-app request, admin language persistence. Error text by code verified in all three languages. |

## 2. Findings and fixes

### Strings and plurals

- Plural keys split into `…One` / `…Other` (all three languages): `venueResultCount`, `tournamentTeamsCount`,
  `teamAvailabilityMembers`, `teamsUi.members`, `ui.teamPlayers`, `home.moreUpcoming`, `errors.rateLimited`.
  Call sites use `plural(locale, n, { one, other }, values, key)` in `theme/format.ts`.
- `errors.rateLimited` is built inside `describeError(reason, copy)`, which has no locale argument, so
  `localeOfCopy(copy)` recovers the locale from the copy object. "1 second" and mk "21 секунда" are tested.
- Counts that stay singular by design (no plural form needed): `ui.counterA11y` ("{count} of {max} characters", max is
  always 2 or more), `ui.teamPlayersOf` ("3/10 players", a fraction), range helpers ("3–120 characters").
- Admin copy has no counted nouns (label: value layout), so it needed no plural forms.
- Admin `content.title` in sq used “…”; the spec requires «…». Fixed.

### Dates, times, numbers

- Phone app (`lib/time.ts`): region tags sq-AL, mk-MK, en-GB; 24-hour `hourCycle: "h23"`; fixed zone Europe/Skopje with
  a device-zone fallback; weekday and month names from Intl; Today/Tomorrow from copy. Verified output (Node ICU):
  sq "e mërkurë, 9 dhjetor", mk "среда, 9 декември", en "Wednesday 9 December" (matches spec 10.3).
- `MatchDetailScreen`: `toLocaleLowerCase()` now uses the locale tag.
- Admin: new `apps/admin/src/lib/format.ts` (`formatTime`, `formatNumber`). Times stay in **UTC** because the column
  headings say "(UTC)" and audit entries must read the same for every staff member; only the 12-hour clock and the
  month names were wrong. Dashboard counts use `Intl.NumberFormat` (1,204 in en).
- `formatPrice(locale, amount, "EUR" | "MKD" | "ALL")` returns "3 €", "300 den" (mk "300 ден"), "400 L" with a
  non-breaking space (spec 10.3). No screen shows a price yet (`MatchRow.price` is a string prop), so it is ready and
  tested but not wired.
- Ordinals: nothing in the app prints "2nd" or "i 2-ti" today. Spec 10.2 has a waitlist-position sentence; when it is
  built it needs its own message per language (sq "i 2-ti", mk "втор", en "2nd"), not number formatting. Standings use
  "1." which reads correctly in all three.
- Scores: `formatScore` already uses an en dash with thin spaces; now covered by a test.

### API language

- Every request from the phone app now carries `Accept-Language: sq|mk|en` (`setApiLocale`, set from `App.tsx` whenever
  the language changes) in addition to the existing `locale` query parameter on the catalog and search endpoints.
  The server does not read the header yet (only CORS allows it); error texts are code-based and translated on the
  phone, never taken from the server's `detail`.
- Admin never shows server text (it translates by HTTP status); the English `problem()` details in
  `apps/admin/src/app/api` and `lib/*-routes.ts` are not user-visible.

### Admin site

- `<html lang>` starts as `sq` and follows the language switch; the language is now remembered in `localStorage`
  (`ekipa.admin.locale`, read after the first render so server and browser agree).
- Table headings may wrap (they were `nowrap`), so long sq and mk headings no longer widen the table.
- `metadata` in `layout.tsx` ("EKIPA Admin", English description) is static and brand-level; not localized.

## 3. Long text (30-50% longer in sq and mk)

| Component | Problem | Fix |
|---|---|---|
| `TabBar` | one line, no shrink: mk "Натпревари" (10 characters) can clip at 360 dp and 1.3x | `adjustsFontSizeToFit`, `minimumFontScale` 0.8, label stretches the full tab; the full name stays the accessibility label |
| `ScreenHeader` | back-title headline was one line | up to two lines (the header row has a minimum height, not a fixed one) |
| `MatchRow` | time column was a fixed 56 dp, so "сабота, 26 септ." could not grow | `minWidth` 56, `maxWidth` 80; stacked layout at large text unchanged |
| `SectionHeader` | long action link could push the title out | link may shrink, at most 60% of the row |
| `FilterChip` | long label could exceed the screen width | chip `maxWidth: 100%`, label shrinks and wraps |
| `SportTag` | one-line name could overflow a narrow row | tag `maxWidth: 100%`, name shrinks with an ellipsis; full name is the accessibility label |
| Invitation row (`MatchesScreen`) | two trailing buttons squeezed the title at large text | buttons stack when `useLargeText()` |

Already fine (checked): `Button` (wraps, grows), `SegmentedControl` (wraps; changed by the accessibility work in
parallel), `ConfirmDialog` (buttons stack at large text), `EmptyState` and banners (wrap), `ListRow` (title two lines).
Single-line truncation that remains on purpose: user content only (team names in `Scoreboard` compact, `BracketView`,
`StandingsView`), each with the full text in the accessibility label.

## 4. Fonts and glyphs

- `fonts.ts` loads Fira Sans Extra Condensed 600 and 700 and IBM Plex Sans 400, 500 and 600. These are the complete
  Google Fonts files (Latin, Latin Extended, Cyrillic).
- `fontCoverage.test.ts` parses each TTF `cmap` and fails if any character in any sq, mk or en string is missing, and
  separately checks ë Ë ç Ç and ѓ Ѓ ќ Ќ ѕ Ѕ џ Џ љ Љ њ Њ ј Ј plus the printed punctuation (– — … · € ’ „ “ « »).
  **Glyph gaps today: none.**
- Italics are banned (Macedonian italic letter forms differ); the test scans the source for `fontStyle: "italic"`.
- Diacritic headroom (spec 3.5): `title` was 30/34 (1.13), below the 1.15 minimum for any style that can contain
  letters. Now 30/35. All other text styles pass; number-only styles (`score`, `kitNumber`, `time`, `scoreCompact`)
  are at least 1.0. Tested. The spec table still says 34 and should be updated.
- **HUMAN (device):** render "ЃОРЃИ ЌЕРКА ЏЕЗВА ЉУБЕН ЊОКИ ЅВЕЗДА" and "ËSHTË ÇELË" in `title`, `sectionLabel`, `badge` and the
  tab bar on a real Android phone and an iPhone SE, with and without `includeFontPadding`.

## 5. Tests added or extended

| File | What it checks |
|---|---|
| `apps/mobile/src/theme/__tests__/localization.test.ts` | parity, empty, placeholders, untranslated sq/mk, Cyrillic, quotes, hacks, One/Other pairs, for all three copy sets |
| `apps/mobile/src/theme/__tests__/plurals.test.ts` | CLDR categories for sq, mk, en; every counted noun at 1, 2, 11, 21; `formatScore`, `formatPrice` |
| `apps/mobile/src/lib/__tests__/time.test.ts` | 24-hour times, zone and DST, weekday and month names, Today/Tomorrow, day boundaries, numbers |
| `apps/mobile/src/theme/__tests__/longText.test.tsx` | pseudo-localization (+40%, accents): `TabBar`, `MatchRow` (normal and large text), chips, section header, sport tag, segmented control |
| `apps/mobile/src/theme/__tests__/fontCoverage.test.ts` | glyph coverage, diacritic headroom, no italics |
| `apps/mobile/src/i18n/__tests__/apiLocale.test.ts` and `languageSwitch.test.tsx` | `Accept-Language` follows the language switch; error text by code per language, rate-limit seconds |
| `apps/mobile/src/i18n/__tests__/hardcodedStrings.test.ts` | widened detector |
| `apps/admin/src/__tests__/hardcodedStrings.test.ts` | admin detector, `html lang` wiring |
| `apps/admin/src/lib/__tests__/format.test.ts` and `app/__tests__/page.test.tsx` | admin 24-hour dates, language switch, `html lang`, persistence |

## 6. Needs a native speaker (HUMAN)

New or changed strings (I am not a native speaker of either language; grammar below is from reference rules):

1. sq plural forms: "1 fushë / N fusha", "1 ekip / N ekipe", "1 anëtar / N anëtarë", "1 lojtar / N lojtarë",
   "+1 tjetër / +N të tjera", "pas 1 sekonde / pas N sekondash".
2. mk plural forms: "1 терен / N терени", "1 тим / N тимови", "1 член / N членови", "1 играч / N играчи",
   "+1 друг / +N други" (does "уште N" read more naturally?), "за 1 секунда / за N секунди".
3. mk "терен" for a venue (alternatives: игралиште, сала). The spec and copy mix "терен" and "игралиште"-style words.
4. sq "shokë" (`removeFriendTitle`, friends list) against "miq" (`noFriendsToInvite`): pick one word for "friends".
5. sq register: the copy uses "ti" throughout (matches spec 10.1); confirm the Tosk and Gheg mix ("s'ka", "çfarë", "Kërkoja")
   reads naturally in both Prishtina and Tirana.
6. mk "Gold I" and other rank names are left in Latin as game ranks; confirm that is wanted in Cyrillic UI.
7. All mk strings were checked mechanically for Cyrillic and for equality with sq and en, not for fluency. A full
   proofreading pass of both languages is still open, including the spec 10.2 key moments.

## 7. Open items and risks

- **Device check (HUMAN):** tests run on Node's ICU. Hermes uses the platform's Intl, so confirm on Android and iOS that
  the sq-AL and mk-MK month abbreviations ("dhj", "дек.") and weekday names appear, and that `Europe/Skopje` is
  resolved (the code falls back to the device zone, which is the same zone for pilot users).
- Dead strings (no reader in `apps/`, kept to avoid unrelated churn): `teamMatchRefereeUserId`, `tournamentBack`,
  `authError`, `matchUi.youAreIn`, `matchUi.attendance`, `teamsUi.membersOne/Other`, `moderationUi.appealLabel`,
  `tournamentUi.teamsTitle`, `ui.disabledNoSport`, `ui.disabledLicence`, `ui.offlineBody`, and the top-level `footer`
  ("EKIPA • Maqedonia e Veriut", which spec 10.1 lists as a thing not to print).
- The spec type table should read `title` 30/35.
- A pseudo-locale build (every string passed through `pseudo()` at runtime) is not wired into the app; the
  render tests apply it to the components that matter. A runtime `pseudo` locale would catch the rest in a manual pass.
- Shared files: during this work the accessibility pass edited the same theme files (`tokens.ts`, `rows.tsx`,
  `Screen.tsx`, `Chip.tsx`, `SectionHeader.tsx`, `globals.css`, …), so commits that touch them can contain its hunks.
