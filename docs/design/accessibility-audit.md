# Accessibility audit (launch-polish)

Date: 2026-12-05. Standard: WCAG 2.2 Level AA, plus the rules in `docs/design/brand-and-ui.md` (44 pt targets,
200% text, status never by colour alone). Scope: every phone screen in `apps/mobile` (through the design system in
`src/theme/ui` and the screens that compose it) and every admin page in `apps/admin`.

**Method and limits.** Code-level audit only. Docker, the API and a device were not available, so nothing was
heard in VoiceOver, TalkBack or NVDA and nothing was seen at 200% on a screen. What was done instead:

- Read every interactive component and screen for role, name, state, size, focus and live-region behaviour.
- Recomputed contrast for every colour pair the code draws (mobile tokens and admin CSS).
- Added Jest tests that render components and screens with `react-test-renderer` / jsdom and fail when a rule is
  broken (list at the end). They give regression protection, not proof that a screen reader reads it well.

**Conformance statement: NOT DETERMINED.** No WCAG 2.2 A/AA criterion was found failing in the code after the
fixes below, but the criteria that need a real assistive technology or a rendered page are untested (see "Open").
Do not publish an accessibility statement claiming conformance until the device checks in section 4 are done.

## 1. Findings and status

Severity: Critical blocks a group of users, Serious is a major barrier with a workaround, Moderate causes
difficulty, Minor is an annoyance.

### Phone app

| # | Finding | WCAG | Severity | Status |
|---|---|---|---|---|
| M1 | **Buttons inside rows were unreachable by screen readers.** `ListRow` was a `Pressable` (or an `accessible` `View` when it had a label) that contained its `trailing` buttons. VoiceOver and TalkBack treat an accessible parent as one element and hide its children, so Accept / Decline / Add friend / Remove / Invite / the overflow (Report, Block) button on every row could not be focused. Same for the "Create a match here" action and the "matches today" link in `VenueRow`. | 4.1.2, 2.1.1 | Critical | **Fixed.** `ListRow` now renders the text part (avatar, title, lines) as one element and puts `trailing` and the new `below` slot beside it, never inside it. `VenueRow` uses `below`. Test: "rows: trailing buttons ... are siblings" (also fails on any nested Pressable). |
| M2 | **Toast action hidden for the same reason.** The toast was a `Pressable` with the "Undo" button inside. | 4.1.2, 2.2.1 | Serious | **Fixed.** Toast is a `View` with `role=alert` and a polite live region; only the message area is the dismiss `Pressable`. |
| M3 | **Toast too short for screen reader users** (4 s, 6 s with an action). | 2.2.1 | Moderate | **Fixed.** With a screen reader on the toast stays 12 s. Still announced once with `announceForAccessibility`. |
| M4 | **Row buttons had no context.** Dozens of "Accept", "Decline", "Remove", "Add friend", "Join", "More actions" buttons read the same in a list. | 2.4.6, 2.5.3 | Serious | **Fixed** for every repeated row action: accessibilityLabel is "Accept, {name}" etc. (invitations, friend requests, team roster, squads, search players, picker invite, overflow buttons). The visible label is unchanged, so label-in-name holds. |
| M5 | **Segmented control touch target about 38 pt** (the 40 pt track minus border and padding, plus a 2 pt hitSlop). | 2.5.8, brand 6.5 | Moderate | **Fixed.** Segments are 34 pt tall with a 5 pt hitSlop = 44. Test "chips, segmented control, tab bar and header controls". |
| M6 | **Segment labels clipped at large text** (`numberOfLines={1}`). | 1.4.4, 1.4.10 | Serious | **Fixed.** Labels wrap and the track grows. |
| M7 | **Text capped below 200%.** Title 1.5, headline 1.6, section label 1.6, button 1.6, label 1.8. These all wrap in a container that grows, so the cap only reduced the size. | 1.4.4 | Serious | **Fixed.** `WRAPPING_CAP = 2` for text that wraps. Text in fixed containers (score, kit number, time column, badge, day label, crest, avatar initials, tab label) keeps 1.2 to 1.4 and is on an allowlist in the test. Spec table in `brand-and-ui.md` §3.2 updated. See "Accepted deviations". |
| M8 | **Confirm dialog could push its buttons off screen at 200%** (title, body and stacked buttons in a plain `View`). | 1.4.4, 2.1.1 | Serious | **Fixed.** Content scrolls inside a dialog capped to the safe area. |
| M9 | **Small link targets.** "disabled reason" link in `Button` was an inline text `onPress` (about 18 pt); the section header link was 20 pt tall; the venue "matches today" link had 12 pt hitSlop (42 pt); header text button had no minimum width. | 2.5.8 | Moderate | **Fixed.** Each is now a `Pressable` with a 44 pt target. |
| M10 | **Qualifying teams in standings marked by a coloured left border only**, and the row's `accessibilityLabel` was on a non-accessible `View`, so it was never spoken. | 1.4.1, 4.1.2 | Serious | **Fixed.** A check icon is drawn next to qualifying teams, and every row is one spoken sentence ("1. Alpha, P 2, W 2 ..., Qualifies for the knockout stage"). Team names wrap to two lines. |
| M11 | **Bracket: winner shown by colour and weight only; selected game by border colour only; fixture read as separate fragments.** | 1.4.1, 1.3.1 | Moderate | **Fixed.** Check icon on the winner, 2 pt border on the selected game, and one label per fixture ("Delta, Echo, 1 – 3, Echo, Final score"). Team names wrap. |
| M12 | **Checkbox (age confirmation) error was plain red text**, not announced and not tied to the control. | 3.3.1, 4.1.3 | Serious | **Fixed.** `InlineMessage` (alert role, icon, live region) and the error is also the checkbox's hint. |
| M13 | **Score entry error** in tournaments was text only with a live region (no icon). | 1.4.1, 3.3.1 | Minor | **Fixed.** Uses `InlineMessage tone="error"` (icon + alert). |
| M14 | **Search results change silently.** Loading, results and the empty state are not announced. | 4.1.3 | Moderate | **Partly fixed.** The result area is a polite live region (Android) and "nothing found" is announced (iOS and Android). A results count needs a new string ("12 results"): see Open O3. |
| M15 | Contrast: pairs used by components but not in the spec table (text on the next-match ticket, link on sunken, success/warning/info text on `surface`, brand.800 on `surface`, selected-row and pressed backgrounds, empty-slot outline, tab bar marker, banner bars). | 1.4.3, 1.4.11 | n/a | **Verified.** All pass. `contrast.test.ts` now has 127 cases, including a matrix of every text colour on `bg`, `surface` and `sunken`. One graphic is below 3:1 on purpose: the free part of the long spots bar (`neutral.300` on white, 2.2:1). It repeats the "n spots" text next to it and the filled part is ink. |

Checked and already correct (kept as is): `Button` (role, busy and disabled state, disabled reason as hint, 48 or
44 pt), `FilterChip` and `ChipRow` (radio or checkbox role, selected state plus a check icon, 36 pt + 4 pt hitSlop,
radiogroup name and hint), `TextField` (visible label, optional marker, helper and error with alert icon, error as
live region and as hint, counter hidden from readers, 44 pt show/hide button), `Banner` and `InlineMessage` (alert
role for errors, polite live region, 44 pt close), `TabBar` (tablist, tab role, selected state, 56 pt tall, 44 pt
minimum width), `ScreenHeader` (title is a header, back button 44 pt and named for the real parent), `SectionHeader`
(header role), `EmptyState` (header), `ErrorState` (alert), `LoadingState` (progressbar, busy, delayed 300 ms),
`Icon` (decorative icons hidden, labelled icons are images), `Avatar`, `Crest` and venue thumbnail (hidden), `SpotsLeft`
(spoken as "3 free spots of 10", bar hidden), `StatusBadge` (always a word), `MatchRow` (one spoken sentence), dialogs
(`accessibilityViewIsModal`, title is a header, Android back and scrim cancel, `animationType="none"` with reduced
motion), reduced motion in press scale, skeleton, live dot, toast and header rule (all through `useReducedMotion`).

### Admin site

| # | Finding | WCAG | Severity | Status |
|---|---|---|---|---|
| A1 | **Every page had the same document title** ("EKIPA Admin"). | 2.4.2 | Moderate | **Fixed.** `AdminFrame` sets "{page} · EKIPA Admin" and "Staff sign-in · ..." when signed out, in the chosen language. |
| A2 | **Focus did not move when a detail panel opened** (users, content, matches, tournaments and the moderation report). A keyboard user pressed "Open" and the panel appeared elsewhere with focus still on the button; closing it lost focus. | 2.4.3, 3.2.2 | Serious | **Fixed.** Focus goes to the panel heading (`tabIndex=-1`) and returns to the "Open" button on close. |
| A3 | **Focus ring clipped** inside the segmented control and language switch (`overflow: hidden`). | 2.4.7, 2.4.11 | Moderate | **Fixed.** Ring is drawn inward there. |
| A4 | **Skip link target showed a page-wide outline** when focused. | 2.4.7 | Minor | **Fixed.** `main` (not a control) has no outline. Test makes sure it is the only outline removal. |
| A5 | **No forced-colours support.** Selected segments, language, current page and selected rows were shown by background colour only, which Windows high contrast removes. | 1.4.1, 1.4.11 | Moderate | **Fixed.** `@media (forced-colors: active)` adds outlines and borders. |
| A6 | Row range ("1–20") changed on paging without an announcement. | 4.1.3 | Minor | **Fixed.** `role="status"`. |
| A7 | Contrast of every `--ek-*` pair used by the CSS. | 1.4.3, 1.4.11 | n/a | **Verified.** All pass (`lib/__tests__/accessibility.test.ts`). Focus ring on `sunken` is 2.83:1, but the ring is drawn 2 px outside the control on `canvas` or `paper`, so it is not a real pair. |

Checked and already correct: landmarks (banner, `nav` with a label, `main#main`, one `h1`), skip link as the
first focusable element, `aria-current="page"`, language switch with `aria-pressed` and `lang` on each name,
tables with a caption, `th scope="col"` and `th scope="row"` and a hidden name for the action column, "Open {name}"
labels on row buttons, every field a `<label for>` with help and error linked by `aria-describedby` and
`aria-invalid`, errors as `role="alert"`, confirmations as `role="status"`, loading as `role="status"` with
`aria-busy`, the typed-confirmation dialog (`role="dialog"`, `aria-modal`, labelled and described, focus trapped,
Escape closes unless busy, focus returns to the opener, consequence and hint as visible text), disabled state
visible by dashed border and text, `prefers-reduced-motion`, a layout that stacks the sidebar under 60 rem and
uses no fixed pixel widths (usable at 200% and 400% browser zoom), 36 px buttons (above the 24 px AA minimum).

## 2. Accepted deviations

1. **Mobile text caps below 2.0 in fixed containers** (score 1.2, kit number 1.2, crest and avatar initials 1.2,
   time, score compact and wordmark 1.4, badge and day label 1.4, tab label 1.3). They are inside boxes whose size
   is part of the layout (a 40 pt crest, the 56 pt time column, a 56 pt tab bar). All of them are still at least
   13 pt at normal size and are paired with a wrapping label that does scale (the match title, the tab's icon and
   name, the spots text). WCAG 1.4.4 allows this only if nothing is lost; it is not lost, but check it on a device.
2. **Admin buttons are 36 px, not 44 px.** Meets WCAG 2.5.8 AA (24 px). Admin is a dense desktop tool; raise
   to 44 px if staff use tablets.
3. **Admin type is set in px**, so browser zoom works but "text only" size changes do not. Meets 1.4.4 through
   zoom. Switching to rem is a larger CSS change.

## 3. Open (needs a person, a device or a new string)

| # | Item | Why it is open |
|---|---|---|
| O1 | **Focus return after mobile dialogs.** React Native does not return screen reader focus to the control that opened a `Modal`. iOS usually does; TalkBack often leaves focus at the top. Needs a device check, and if it fails, an `AccessibilityInfo.setAccessibilityFocus` call on close with a ref to the trigger. | No device. |
| O2 | **Heading and focus order, reading order of each screen** in VoiceOver and TalkBack (including the Home ticket, match detail, and the horizontal bracket). | No device. |
| O3 | **Search result count announcement** ("12 results") and a status line for loading. Needs one new string in sq, mk and en. | Another agent is editing `packages/i18n`. Add `search.resultsCount` (plural) and call `AccessibilityInfo.announceForAccessibility` in `SearchScreen`. |
| O4 | **Abbreviated standings columns** (P, W, D, L, GD, Pts) are read as letters. The row label repeats them. Longer column names ("Played", "Won") need new strings. | New strings. |
| O5 | **Language of text** (WCAG 3.1.1 / 3.1.2). React Native has no `lang` prop; names of cities and teams in the other alphabet are read with the wrong voice. Nothing to do in code today. | Platform limit. |
| O6 | **Screen-reader pass of the admin site** with NVDA + Firefox or Chrome (tables, dialog, live regions) and 200% / 400% zoom with a real browser. | No browser session. |
| O7 | **Colour-blind check** of Live (red) next to Confirmed (green) badges. Both carry a word and Live has a dot, so it should pass. | Needs eyes. |
| O8 | **Mobile text at 200% on an iPhone SE** for the Home ticket, tab bar (5 labels at 1.3 in about 75 pt each), `MatchRow` stacked layout and chip rows. | No device (finish-gate review blocker 2 covers the same). |

## 4. Manual test script (for the device pass)

1. iOS VoiceOver, sq: sign in, Home, Matches (accept an invitation by swiping to the Accept button in its row),
   Search (add a friend, open the overflow menu), Teams, a match detail, a tournament bracket and standings.
2. Android TalkBack, mk: the same, plus the hardware back button and the toast ("Undo" must be reachable).
3. Settings > Display size and text > largest, then Accessibility > Display > Larger text at 200%: every screen,
   look for clipped text, overlapping rows, buttons you cannot reach in a dialog.
4. Settings > Reduce motion: no press scale, no pulsing Live dot or skeleton, dialogs appear without fading.
5. Admin: keyboard only (Tab, Shift+Tab, Enter, Escape) through users, moderation and licences; NVDA; 200% and
   400% zoom; Windows high contrast.

## 5. Tests added or extended

| File | What it guards |
|---|---|
| `apps/mobile/src/theme/__tests__/accessibility.test.tsx` | Renders buttons, chips, segmented control, tab bar, headers, banners, fields, rows (player, team, venue, match), toast, empty and error states, dialogs, the bracket and the Home screen; fails on any `Pressable` without a role, an accessible name, a 44 pt target (size plus hitSlop), or that contains another `Pressable`; unlabelled `TextInput`; type steps capped below 200% outside the fixed-container allowlist; reduced motion on dialogs; source rules (no `Touchable*`, every `Pressable` has a role, images hidden or labelled, no `allowFontScaling={false}`, animations use the reduced-motion hooks, icons decorative by default). |
| `apps/mobile/src/theme/__tests__/contrast.test.ts` | 127 cases: spec table pairs, every pair added by this audit, and every text colour on every surface. |
| `apps/mobile/src/tournaments/__tests__/StandingsView.test.tsx`, `BracketView.test.tsx` | Updated for the spoken labels and the decorative icons. |
| `apps/admin/src/components/__tests__/accessibility.test.tsx` | Landmarks, skip link first in tab order, page title, `aria-current`, `lang` on language buttons, table caption and scopes, labelled controls, focus to the detail heading and back, dialog role, modal, focus trap, Escape and focus return, visible reason for a disabled confirm. |
| `apps/admin/src/lib/__tests__/accessibility.test.ts` | Contrast of every admin colour pair (text and UI), focus-visible rule and the single allowed outline removal, inward ring in clipped containers, reduced motion, forced colours, 200% zoom layout rules, minimum control size. |
