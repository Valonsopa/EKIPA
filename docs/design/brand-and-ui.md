# EKIPA brand and UI specification

Status: proposal for `launch-polish`, 2026-12-04. Replaces the sport-tinted dark theme in
`apps/mobile/src/theme/sportTheme.tsx` and `components.tsx`, and the purple dark theme in
`apps/admin/src/app/globals.css`.
Inputs: `docs/design/persona-walkthrough.md`, `docs/design/ux-root-causes.md`, and four iPhone screenshots
(`01-home`, `02-explore-empty`, `03-official-teams-error`, `04-explore-no-results`).

This document is binding for new UI work. Token names in `code` are the names to use in
`apps/mobile/src/theme/tokens.ts` and in the admin CSS custom properties. When this document and a screen
disagree, fix the screen.

**What the brand is.** EKIPA is the fixture list on the clubhouse wall, the whiteboard with tonight's
line-ups and the orange training bib that says you're in. It is printed and practical, and it is about
games happening tonight in Tirana, Prishtina and Skopje. It is not a "find your passion" app.

---

## 1. Principles

1. **Games first, brand second.** Every screen leads with real things: a time, a place, a format, spots
   left. If a screen has nothing real to show, it says exactly what to do next (section 10).
2. **One orange, used for action.** Bib orange `#F2541B` marks the single main action on a screen, plus
   focus and the active tab. Everything else is ink on paper. Colour means status, never decoration.
3. **Print, not glow.** Flat paper surfaces, hairline rules and condensed scoreboard type. No gradients,
   glows, blur or glass. Depth comes from borders. Only overlays (dialogs, sheets) get a shadow.
4. **Dense and scannable.** Lists are compact rows (about 68 pt high), not cards. Someone on an iPhone SE
   must see their next match plus three games tonight without scrolling.
5. **Say why.** A control is never silently unavailable. Disabled states show a reason, and errors name
   the field and the fix.
6. **Local, not national.** Use city and neighbourhood names, the local time and both alphabets. Never
   use flags, national colours, eagles, suns or club crests.
7. **Same in three languages.** Layouts are sized for the longest of sq, mk and en (usually sq or mk is
   20–35% longer than en). Nothing truncates a verb on a button.

### Never

- Purple, violet or blue-to-purple anything, including gradients, washes and "ambient" blobs
  (`SportThemeBackdrop` glows, admin `.ambient`).
- Glassmorphism, background blur, neon outer glows, `box-shadow` used as glow.
- Neon accents on near-black, and dark mode as the default identity.
- Recolouring chrome (buttons, nav, links, chips) by sport. `SPORT_THEMES` accent colours are retired.
- Pill shapes (`borderRadius: 999`) on buttons, chips, inputs or badges. Circles are for avatars and
  status dots only.
- Emoji as icons or as decoration in UI copy.
- A hero card plus a big call to action as the top of a screen. Stock sport photos (the football hero
  in `01-home`).
- Slogans as filler: "Sporti na bashkon", "Gjej lojën tënde.", "Luaj. Takohu. Përkasim." and their mk
  and en versions. Taglines live in the app-store listing, not in the app.
- Placeholder-only inputs. A disabled button with no reason. A raw enum on screen (`OPEN`,
  `CAPTAIN`, `GOLD_I`). The word "API" in user copy.
- Uppercase sentences. Italic Cyrillic.

---

## 2. Colour

### 2.1 Scheme decision

**Light ("paper") is the primary and only scheme at launch.** Set `userInterfaceStyle: "light"` in
`apps/mobile/app.json`, and `<StatusBar style="dark" />`.

Why:
- **Where it's used.** People check the app outdoors at pitches and courts, often in daylight. Dark
  text on paper reads better in sunlight than light text on near-black.
- **Character.** Match-day posters, fixture lists and bibs are print artefacts. A light scheme with one
  orange looks like nothing else in the category, while near-black with a neon accent looks like every
  generated template.
- **Accessibility.** Status colours (green, amber, red, blue) all reach AA as text on light tints
  (2.4). On dark, the same meanings need a second set of values and a second test pass.
- **Scope.** Three languages times two schemes doubles visual QA before the pilot. Dark tokens are
  defined below (2.6) so that v1.1 is a token swap, but they **do not ship** until every screen has
  passed the contrast check in both schemes.

### 2.2 Brand

| Token | Hex | Use |
|---|---|---|
| `brand.500` "Bib orange" | `#F2541B` | Primary button fill, focus ring, active-tab bar, selected-date marker. Never text on light. |
| `brand.600` | `#E04C16` | Primary button **pressed** fill. |
| `brand.700` | `#B23A0C` | Brand-coloured **text** on light: links and tertiary buttons. |
| `brand.800` | `#9C330A` | Text on `brand.100`. |
| `brand.100` | `#FFE1D3` | Background of the "your next match" ticket strip only. |
| `brand.50` | `#FFF0E8` | Pressed background for tertiary buttons and list rows with brand context. |
| `onBrand` | `#17150F` | Text and icons on `brand.500` and `brand.600`. **Never white on orange** (3.47:1, fails). |

### 2.3 Neutrals (warm grey, "paper and ink")

| Token | Hex | Role |
|---|---|---|
| `neutral.0` | `#FFFFFF` | `surface`: rows, inputs, tab bar, dialogs |
| `neutral.50` | `#F5F3EE` | `bg`: screen background ("paper"), header |
| `neutral.100` | `#EBE8E1` | `sunken`: skeletons, disabled fill, segmented track, crest/avatar fallback |
| `neutral.200` | `#D6D1C6` | `divider`: hairlines between rows, header bottom rule. Decorative only, never the only boundary of a control. |
| `neutral.300` | `#B4AEA3` | Inactive slot squares in the spots bar (always paired with text) |
| `neutral.400` | `#857E72` | `borderStrong`: input, chip and secondary-button outlines, disabled dashed border |
| `neutral.500` | `#635E54` | `textTertiary`: metadata, helper text, unselected tab |
| `neutral.700` | `#4A463E` | `textSecondary`: second lines of rows, body on sunken |
| `neutral.800` | `#2B2822` | Pressed fill for ink buttons |
| `neutral.900` | `#17150F` | `text` / `ink`: primary text, selected chip fill, icons, toast background |

Surfaces: `bg` = paper `#F5F3EE`, `surface` = `#FFFFFF`, `sunken` = `#EBE8E1`. List sections are white
`surface` blocks on paper, separated by 24 pt of paper. That is all the "cardness" a list needs.

Borders: `divider` `#D6D1C6` (1 px hairline, `StyleSheet.hairlineWidth` on 3x screens is fine),
`borderStrong` `#857E72` (1 px, use it for every interactive boundary), `focus` = 2 px `brand.500`.

Text levels: `text` `#17150F`, `textSecondary` `#4A463E`, `textTertiary` `#635E54`,
`textDisabled` `#635E54` on `sunken` (we keep disabled text legible on purpose), `textInverse` `#FFFFFF`,
`textLink` `#B23A0C`.

### 2.4 Semantic status colours

Each status has a foreground (text and icons), a tint (badge and banner background) and, where needed, a
solid fill with its on-colour. Status is **never colour-only**: always add a word, a number or an icon.

| Status | fg (text/icon) | tint bg | Solid fill / on-colour | Dot/graphic | Used for |
|---|---|---|---|---|---|
| Open spot | `#1C6B34` | `#E2F0E5` | — | `#238443` | Spots indicator with 3+ spots, "Ka vend" |
| Almost full | `#7A4E00` | `#FBEFD0` | — | `#A36F00` | 1–2 spots left |
| Full | `#4A463E` | `#EBE8E1` | — | `#857E72` | 0 spots, waitlist |
| Live | — | — | `#C21F1A` / `#FFFFFF` | white dot on fill | Match or fixture in progress |
| Confirmed | — | — | `#1C6B34` / `#FFFFFF` | — | You're in, attendance confirmed, team verified |
| Cancelled | `#635E54`, time struck through | `#EBE8E1` | — | — | Cancelled match, withdrawn registration |
| Error | `#B3261E` | `#FBE6E4` | `#B3261E` / `#FFFFFF` (destructive button) | — | Field errors, failed actions |
| Warning | `#7A4E00` | `#FBEFD0` | — | — | Eligibility gaps, expiring invites |
| Success | `#1C6B34` | `#E2F0E5` | — | — | Saved, sent, joined |
| Info | `#1D5A9E` | `#E3ECF7` | — | — | Neutral notices, "how it works" |

Live and error both use red. They are told apart by form: Live is always a **solid** red block with a
pulsing white dot, while Error is red **text** on a pale tint with an alert icon.

### 2.5 Sport markers

**No sport colours.** A sport is shown by its icon plus its name, in `text` colour, inside a `sunken`
tag (component 6.9). `SPORT_THEMES`, `getSportTheme().accent/tint`, `SportThemeBackdrop` and the
`ActivityCard` coloured left border are removed. The sport filter becomes local state on each screen. It is
not global and not persisted (see ux-root-causes §4).

### 2.6 Dark tokens (defined for v1.1, not shipped)

| Token | Light | Dark |
|---|---|---|
| `bg` | `#F5F3EE` | `#121110` |
| `surface` | `#FFFFFF` | `#1B1A18` |
| `sunken` | `#EBE8E1` | `#0C0B0A` |
| `divider` | `#D6D1C6` | `#2E2C29` |
| `borderStrong` | `#857E72` | `#6E6960` |
| `text` | `#17150F` | `#F3F1EC` |
| `textSecondary` | `#4A463E` | `#BDB8AE` |
| `textTertiary` | `#635E54` | `#9A958B` |
| `textLink` | `#B23A0C` | `#FF7A45` |
| `brand.500` fill / `onBrand` | `#F2541B` / `#17150F` | same |

Dark status tints still have to be designed and checked. That work is one of the conditions for shipping dark.

### 2.7 Computed contrast ratios (WCAG 2.x relative luminance)

| Pair | Ratio | Requirement | Result |
|---|---|---|---|
| `text` #17150F on `bg` #F5F3EE | 16.46 | 4.5 | Pass |
| `text` on `surface` #FFFFFF | 18.25 | 4.5 | Pass |
| `text` on `sunken` #EBE8E1 | 14.92 | 4.5 | Pass |
| `textSecondary` #4A463E on `bg` / `surface` / `sunken` | 8.47 / 9.39 / 7.67 | 4.5 | Pass |
| `textTertiary` #635E54 on `bg` / `surface` / `sunken` | 5.81 / 6.44 / 5.27 | 4.5 | Pass |
| `onBrand` #17150F on `brand.500` #F2541B (primary button) | 5.27 | 4.5 | Pass |
| `onBrand` on `brand.600` #E04C16 (pressed) | 4.53 | 4.5 | Pass (tight: do not darken further) |
| White on `brand.500` | 3.47 | 4.5 | **Fail: forbidden** |
| `textLink` #B23A0C on `surface` / `bg` | 5.99 / 5.41 | 4.5 | Pass |
| `brand.800` #9C330A on `brand.100` #FFE1D3 | 5.87 | 4.5 | Pass |
| `brand.500` focus ring vs `bg` / `surface` | 3.13 / 3.47 | 3.0 (UI) | Pass |
| `borderStrong` #857E72 vs `surface` / `bg` / `sunken` | 4.02 / 3.62 / 3.28 | 3.0 (UI) | Pass |
| `divider` #D6D1C6 vs `surface` | 1.52 | — | Decorative only, never a control boundary |
| Open fg #1C6B34 on tint #E2F0E5 / on `bg` | 5.57 / 5.91 | 4.5 | Pass |
| Open dot #238443 on `bg` / `surface` | 4.25 / 4.72 | 3.0 | Pass |
| Almost full fg #7A4E00 on tint #FBEFD0 / on `surface` | 6.29 / 7.20 | 4.5 | Pass |
| Almost full dot #A36F00 on `bg` / `surface` | 3.92 / 4.35 | 3.0 | Pass |
| Full fg #4A463E on #EBE8E1 | 7.67 | 4.5 | Pass |
| White on Live #C21F1A | 5.99 | 4.5 | Pass |
| White on Confirmed #1C6B34 | 6.56 | 4.5 | Pass |
| Error #B3261E on tint #FBE6E4 / `surface` / `bg` | 5.46 / 6.54 / 5.89 | 4.5 | Pass |
| White on destructive #B3261E | 6.54 | 4.5 | Pass |
| Info #1D5A9E on tint #E3ECF7 / `surface` | 5.85 / 6.98 | 4.5 | Pass |
| White on ink toast #17150F | 18.25 | 4.5 | Pass |
| Dark: #F3F1EC on #121110 / #1B1A18 | 16.71 / 15.41 | 4.5 | Pass |
| Dark: #BDB8AE / #9A958B on #1B1A18 | 8.80 / 5.83 | 4.5 | Pass |
| Dark: #6E6960 border on #1B1A18 | 3.19 | 3.0 | Pass |
| Dark: #FF7A45 link on #1B1A18 | 6.73 | 4.5 | Pass |

Add a Jest test (`src/theme/__tests__/contrast.test.ts`) that recomputes every pair in this table from
`tokens.ts` and fails below the threshold.

---

## 3. Typography

### 3.1 Families and packages

| Role | Family | Package | Weights to load (export names) |
|---|---|---|---|
| Display: scores, times, kit numbers, titles, section labels, badges | **Fira Sans Extra Condensed** (SIL OFL 1.1) | `@expo-google-fonts/fira-sans-extra-condensed` | `FiraSansExtraCondensed_600SemiBold`, `FiraSansExtraCondensed_700Bold` |
| Text: body, labels, buttons, inputs | **IBM Plex Sans** (SIL OFL 1.1) | `@expo-google-fonts/ibm-plex-sans` | `IBMPlexSans_400Regular`, `IBMPlexSans_500Medium`, `IBMPlexSans_600SemiBold` |
| Admin only: IDs, codes, audit data | IBM Plex Mono (OFL) | `next/font/google` `IBM_Plex_Mono` | 400 |

Why this pair: Fira Sans Extra Condensed has the narrow, upright, slightly mechanical shapes of
scoreboards and shirt numbers without the overused Oswald look. Plex Sans is a sturdy grotesque with open
apertures and some character, and it reads well at 13–15 pt. Both cover Latin Extended and Cyrillic
(Google Fonts subsets `latin`, `latin-ext`, `cyrillic`, `cyrillic-ext`). That includes **ë Ë ç Ç** and
Macedonian **ѓ Ѓ ќ Ќ ѕ Ѕ џ Џ љ Љ њ Њ ј Ј**. Rejected: Barlow and Saira (no Cyrillic), Oswald (overused, weak
lowercase), Inter (the default of every template).

Loading: install with `npx expo install expo-font @expo-google-fonts/fira-sans-extra-condensed
@expo-google-fonts/ibm-plex-sans`. Embed at build time with the `expo-font` config plugin (list the `.ttf`
files from the packages in `app.json` → `plugins`), and keep the splash screen up until the fonts load. Map
the families in `tokens.ts`:

```ts
export const fontFamily = {
  display600: "FiraSansExtraCondensed_600SemiBold",
  display700: "FiraSansExtraCondensed_700Bold",
  text400: "IBMPlexSans_400Regular",
  text500: "IBMPlexSans_500Medium",
  text600: "IBMPlexSans_600SemiBold",
} as const;
```

**Rule:** with custom fonts, choose the weight by **family name** and never set `fontWeight`. Android
otherwise falls back to the system font or a faux bold.

### 3.2 Type scale

Sizes are in pt (dp). "Cap" is the `maxFontSizeMultiplier` value. "Wraps" means `numberOfLines` is not set
and the layout must grow.

| Token | Font | Size / line-height | Letter-spacing | Case | Cap | At 200% text size |
|---|---|---|---|---|---|---|
| `score` | display700 | 56 / 56 | 0 | — | 1.2 | Capped (67 pt). The block stays on one line, and team names wrap below. |
| `kitNumber` | display700 | 32 / 32 | 0 | — | 1.2 | Capped. Fixed square container. |
| `title` (screen title) | display700 | 30 / 34 | 0.2 | Sentence | 2.0 | Wraps, max 2 lines, then ellipsis. |
| `headline` (detail heading, dialog title) | display600 | 24 / 28 | 0.2 | Sentence | 2.0 | Wraps. |
| `time` (row time) | display700 | 22 / 24 | 0 | — | 1.4 | Capped. The row switches to the stacked layout (6.7). |
| `sectionLabel` | display600 | 15 / 20 | 0.8 | UPPER | 2.0 | Wraps. |
| `rowTitle` | text600 | 16 / 22 | 0 | Sentence | none | Wraps to 2 lines (`numberOfLines={2}`). |
| `bodyLarge` (input text) | text400 | 16 / 22 | 0 | Sentence | none | Wraps. The input grows. |
| `body` | text400 | 15 / 22 | 0 | Sentence | none | Wraps. |
| `bodyStrong` | text600 | 15 / 22 | 0 | Sentence | none | Wraps. |
| `button` | text600 | 16 / 20 | 0 | Sentence | 2.0 | Wraps to 2 lines centred, and the button grows in height. Never truncated. |
| `label` (field label, chip) | text500 | 14 / 20 | 0 | Sentence | 2.0 | Wraps. |
| `caption` (meta, helper, error) | text400 | 13 / 18 | 0.1 | Sentence | none | Wraps. |
| `badge` | display600 | 13 / 16 | 0.6 | UPPER | 1.4 | Capped. The badge may wrap to a new line in its row. |
| `dayLabel` ("SOT" under the time) | display600 | 12 / 14 | 0.8 | UPPER | 1.4 | Capped. |
| `tab` | text500 / text600 when selected | 11 / 14 | 0.1 | Sentence | 1.3 | Capped. Labels never wrap and use the short tab names in 6.11. |

Caps follow one rule (a11y audit, `docs/design/accessibility-audit.md`): text that wraps and sits in a container that grows is capped at 2.0 so it reaches 200% (WCAG 1.4.4); only text in a fixed-size container (score, kit number, time column, badge, day label, tab label, crest) keeps a lower cap. `accessibility.test.tsx` enforces it.

Minimum size for reading text is 13 pt. The 11 pt tab label and 12 pt day label are chrome exceptions,
and both stay at least 4.5:1.

**200% check:** at `PixelRatio.getFontScale() >= 1.5`, rows use their stacked layout, the two side-by-side
dialog buttons stack, and chip rows switch from horizontal scroll to wrap. Test on an iPhone SE at
Accessibility Large (about 235%).

### 3.3 Numerals

- Set `fontVariant: ["tabular-nums"]` on `score`, `time`, `kitNumber`, spot counts, prices, table columns
  and countdowns, so that "21:00" and "11:11" have the same width and scores don't jitter.
- QA: render "11:11" above "20:00" in `time`. The right edges must line up on iOS **and** Android. If
  Android ignores the feature, wrap the digits in a fixed-width `View` (`minWidth` measured from "00:00").
- 24-hour time everywhere ("21:00", never "9 PM"), in all three locales. The time is local to the match
  city. Drop "(ora e Shkupit)" and only show a city when the user's city differs from the match city.
- Scores use an en dash with thin spaces: `3 – 2`. Esports series use the same pattern (`2 – 1`) with
  "BO3" in a badge.

### 3.4 Uppercase rules

- Uppercase is **only** used for `sectionLabel`, `badge`, `dayLabel`, and team short names in the
  scoreboard. Use `textTransform: "uppercase"` and store the strings in i18n in sentence case.
- Never uppercase buttons, titles, body copy, user names, venue names or anything longer than 4 words.
- Uppercase text gets positive tracking (0.6–0.8). Lowercase display text gets 0–0.2.

### 3.5 Albanian and Macedonian notes

- **Diacritics headroom.** Ë and Ç (and Ѓ Ќ Ј in Cyrillic) extend beyond cap height and baseline. Display
  line-heights must be at least 1.0 for numbers-only styles and at least 1.15 for any style that can
  contain letters. On Android set `includeFontPadding: false` only together with the line-heights above,
  and test with "ËSHTË ÇELË" and "ЃОРЃИ ЌЕРКА ЏЕЗВА ЉУБЕН ЊОКИ ЅВЕЗДА".
- **No italics.** Macedonian italic Cyrillic uses different letter forms (б, г, д, п, т). React Native
  cannot select the Macedonian `locl` forms reliably, so italics are banned in every locale.
- **Length.** Design every label for the sq or mk string, whichever is longer. Example: en "Join" (4) is
  sq "Bashkohu" (8) and mk "Приклучи се" (11). Buttons are full-width or sized to content, never
  fixed-width.
- **Plurals.** Use CLDR rules. mk `one` = n%10 = 1 and n%100 ≠ 11 ("1 место", "21 место", "11 места").
  sq and en `one` = 1.
- **Quotation marks.** sq «…», mk „…“, en "…".
- **City names per locale.** sq Tiranë / Prishtinë / Shkup, mk Тирана / Приштина / Скопје, en Tirana /
  Prishtina / Skopje. City is a picker backed by an id, never free text, so variants can't miss each other.

---

## 4. Spacing, layout and safe areas

### 4.1 Spacing scale (4-pt)

| Token | pt | Typical use |
|---|---|---|
| `space.0` | 0 | — |
| `space.1` | 4 | Icon to text inside a badge, slot-square gap (2 is the only sub-4 exception) |
| `space.2` | 8 | Gap between chips, between label and field, between field and helper text |
| `space.3` | 12 | Row vertical padding, gap between stacked buttons |
| `space.4` | 16 | **Screen side padding**, row horizontal padding, gap between form fields |
| `space.5` | 20 | Dialog padding |
| `space.6` | 24 | Between sections |
| `space.8` | 32 | Above an empty state, before a destructive zone |
| `space.10` | 40 | — |
| `space.12` | 48 | Empty-state top margin on a full screen |
| `space.16` | 64 | — |

Only use values from this scale. The current code uses 7, 9, 11, 13 and 15. Replace them.

### 4.2 Layout grid

- Portrait only. Baseline device: **375 × 667 pt (iPhone SE)**. Test widths 375, 390, 430.
- Single column. Screen padding is 16 at widths up to 414 and 20 at 428 and above. List sections run full
  width (white blocks edge to edge) with 16 pt content inset. Row dividers are inset 16 from the left, or 72
  for rows with a 40 pt avatar or crest.
- Two-column layout is only allowed for the score block and for pairs of secondary buttons where both
  labels fit in every locale.
- Forms: one field per line, 16 pt between fields. The primary button is the last element and is
  full-width. It is sticky at the bottom only on create flows longer than one screen.

### 4.3 Safe-area rules

1. Add `react-native-safe-area-context` and wrap `App` in `SafeAreaProvider`. Read insets with
   `useSafeAreaInsets()`, never hard-code 20, 44, 47 or 59.
2. **The header never scrolls.** `ScreenHeader` (6.1) sits outside the `ScrollView`. Its background is
   opaque `bg`, and its height is `insets.top + 52`. Nothing is drawn under the status bar, notch or
   Dynamic Island except that opaque background.
3. **Android**: SDK 58 is edge-to-edge, so the same `insets.top` padding applies. Use `<StatusBar
   style="dark" />` with no translucent background colour tricks. The header provides the colour.
4. **Bottom**: the tab bar adds `paddingBottom: Math.max(insets.bottom, 8)`. Sub-screens without a tab
   bar that have a sticky action add `insets.bottom + 12` below it. Scroll content always ends with
   `paddingBottom: space.6` above the tab bar or sticky action.
5. **Keyboard**: forms use `KeyboardAvoidingView` (iOS `padding`) or `keyboardShouldPersistTaps="handled"`,
   so the focused field and its error stay visible.
6. **Dev-menu zone**: keep the **bottom-right 72 × 72 pt area** directly above the tab bar or bottom inset
   free of small controls. No FAB, no icon button, no toast action, no chip goes there. Full-width buttons
   may cross it, because most of their target lies outside it. "Create match" lives in the header (6.1),
   not in a floating button.
7. Horizontal scrollers bleed to the physical screen edge (they are not clipped at 16 pt). See 6.5.

---

## 5. Radius and elevation

| Token | Value | Applies to |
|---|---|---|
| `radius.sm` | **4** | Buttons, inputs, chips, badges, segmented control, slot squares (use 1 there), thumbnails, crests, toasts, banners. Square-ish like kit tags and scoreboard tiles. |
| `radius.md` | **10** | Dialogs, bottom sheets (top corners only), the "next match" ticket block. |
| `radius.full` | circle | Avatars and status dots **only**. |

That's all of them. List sections have **no radius** (they run edge to edge). Retire 11, 12, 13, 14, 17, 18
and 999.

Elevation:

| Level | Use | Spec |
|---|---|---|
| 0 | Everything in the page | No shadow. Separation comes from `divider` and paper-vs-white. |
| 1 | Sticky header after scroll | No shadow. A `divider` bottom rule fades in when `scrollY > 4`. |
| 2 | Dialogs, sheets, toasts | iOS `shadowColor #17150F, opacity 0.16, radius 16, offset (0, 4)`. Android `elevation: 6`. Plus a scrim `rgba(23,21,15,0.48)` behind dialogs and sheets. |

---

## 6. Components

Every interactive element has a **minimum 44 × 44 pt touch target**. Use `hitSlop` when the visual is
smaller (chips at 36, icon glyphs at 24). Every `Pressable` sets `accessibilityRole`, and every state is
also reflected in `accessibilityState`. Pressed feedback is required everywhere (section 9).

### 6.1 Screen header (`ScreenHeader`)

- Opaque `bg`, `paddingTop: insets.top`, content row height 52, horizontal padding 16 (back button
  starts at 4 so the chevron lines up optically).
- **Tab-root screens** (Home, Matches, Teams, Profile): no back button and no wordmark. The left side is
  the `title` style ("Ndeshjet"). On Home the left is the **city switcher**: the city name in `headline`
  plus a `chevron-down` icon, the whole thing one 44 pt button that opens a sheet with Tiranë, Prishtinë,
  Shkup.
- **Sub-screens**: a `chevron-left` icon button (44 × 44) on the left, labelled for screen readers with
  the parent name ("Kthehu te Ekipet"). The title is in `headline` on one line with ellipsis, and the
  full title repeats in the content if it's truncated. It always goes back to the real parent, never to
  Profile.
- **Right side**: up to 2 icon buttons (44 × 44, 24 pt glyph) or 1 text button ("Krijo" in
  `textLink`). Sign out never goes here (it moves to the bottom of Settings, with a confirm dialog).
- Bottom rule: `divider`, visible only after scrolling.
- The wordmark "EKIPA" (display700, 22, tracking 1.5, ink) appears only on the welcome, sign-in and splash
  screens.

### 6.2 Buttons (`Button`, single component, `variant` prop)

Shared: height 48 (`size="md"`) or 40 visual / 44 hit (`size="sm"`, used in rows). `radius.sm`. Horizontal
padding 16. `button` type. Optional leading icon 20 pt, gap 8. Full-width in forms and dialogs, sized to
content in rows.

| Variant | Default | Pressed | Disabled | Loading |
|---|---|---|---|---|
| **Primary** (max 1 per screen) | Fill `brand.500`, label and icon `onBrand` | Fill `brand.600`, scale 0.98 | Fill `sunken`, **1 px dashed `borderStrong`**, label `textTertiary`, leading icon replaced by `lock-outline`, plus a reason line (below) | Label replaced by a progressive verb ("Duke u bashkuar…"), a 20 pt `ActivityIndicator` (`onBrand`) in place of the icon, width locked to its pre-loading width, `accessibilityState.busy` |
| **Secondary** | Fill `surface`, 1.5 px `text` border, label `text` | Fill `sunken` | Same as primary disabled | Same, spinner `text` |
| **Tertiary** (text) | No fill or border, label `textLink`, 44 pt hit area | Fill `brand.50` | Label `textTertiary`, no underline, plus reason | Spinner `textLink` |
| **Destructive** | Fill `#B3261E`, label white | Fill `#8F1E18`, scale 0.98 | Same as primary disabled | Spinner white |
| **Destructive secondary** (rows: "Largo", "Blloko") | Fill `surface`, 1.5 px `#B3261E` border, label `#B3261E` | Fill `#FBE6E4` | Same as primary disabled | Spinner `#B3261E` |

**Disabled must look different in shape, not just opacity.** No colour fill, a dashed outline and a lock
icon. **Never use opacity for disabled.**

**Reason line (`disabledReason` prop, required when `disabled`)**: rendered directly under the button as
`caption`, `textSecondary`, with a 16 pt `information-outline` icon. When the fix lives elsewhere it
includes a `textLink` action. Example: "Shto një sport në profil për të krijuar ekip. **Shto sportin**".
Screen readers get `accessibilityHint` = the reason.

**When to disable:**
- **Forms:** keep primary **enabled**. On tap, validate, show field errors (6.3), and move focus to the
  first error.
- **Disable** only when the action can't happen for a reason outside the current form: the match is full
  (show "Hyr në listën e pritjes" instead), the user isn't eligible, or an action is already in flight.
  Show the reason every time.

### 6.3 Text input (`Field`)

Anatomy, top to bottom:
1. **Label** (always visible): `label` style in `text`, 8 pt above the field. Optional fields add
   "(opsionale)" / "(опционално)" / "(optional)" in `textTertiary`. Required is the default and gets no
   asterisk.
2. **Field**: height 48 (multi-line: min 96, grows to 160 then scrolls), `surface` fill, 1 px
   `borderStrong`, `radius.sm`, padding 12 × 16, text `bodyLarge`, placeholder in `textTertiary` written
   as **an example, not a label** ("p.sh. FC Lagja" / "на пр. ФК Маало" / "e.g. FC Lagja").
3. **Helper** (if any): `caption` `textSecondary`, 8 pt below. Use it to state format rules **before**
   the user types.
4. **Error** (replaces the helper): `caption` in `#B3261E` with a 16 pt `alert-circle-outline`, and the
   border becomes 2 px `#B3261E`. The text says what is wrong and how to fix it.
5. **Counter**: `caption` `textTertiary`, right-aligned on the helper line, shown once length reaches 80%
   of max, or always for bio and description. It turns error-coloured over the limit. Format: "88/100".

States: focus = 2 px `brand.500` border (no glow). Disabled = `sunken` fill with dashed border.
Read-only = no border, `sunken` fill.

Format rules (server rules shown up front):

| Field | Helper text (sq) | Keyboard and behaviour |
|---|---|---|
| Username | "3–30 shkronja latine, numra ose _. Pa hapësira." | `autoCapitalize="none"`, `autoCorrect={false}`, lowercase on blur |
| Password | "Të paktën 12 karaktere." plus a live count | `secureTextEntry`, show/hide icon button 44 × 44 |
| Email | — | `keyboardType="email-address"`, `autoComplete="email"`, trim |
| Verification code | "Kodi me 6 shifra që të dërguam te {email}." | `keyboardType="number-pad"`, `textContentType="oneTimeCode"`, 6 boxes or a single field with tracking 8, plus a "Dërgo kod të ri" link with a 60 s countdown |
| Team / match name | "3–100 karaktere." | Trim, counter at 80 chars |
| Description | — | Counter always shown, max 500 |
| City | — | **Picker**, not text |
| Date and time | — | Picker. Default "Sot" plus the next full hour. |
| Score | Label with the sport's unit ("Golat", "Pikët", "Raundet", "Hartat") | `number-pad`, 0–999 |
| People (invite, referee) | — | **@username search picker**, never a raw ID |

`accessibilityLabel` = the label. `accessibilityHint` = the helper or error.

### 6.4 Filter chips (`Chip`, `ChipRow`)

- Visual 36 pt high (44 hit via `hitSlop` of 4), `radius.sm`, padding 0 × 12, `label` type, optional 16 pt
  leading icon.
- Unselected: `surface` fill, 1 px `borderStrong`, `text` label.
- **Selected: `text` (ink) fill, white label, leading `check` icon 16 pt** (so the state is not carried by
  colour alone). Selected chips are ink, not orange, because orange is reserved for the primary action.
- Pressed: `sunken` fill for unselected, `neutral.800` for selected.
- `accessibilityRole="radio"` for single-select groups (in a `radiogroup`) and `"checkbox"` for
  multi-select.

**Row rules (`ChipRow`):**
- **6 options or fewer, and they fit on 2 lines in the longest locale: wrap** (`flexWrap: "wrap"`, gap
  8). This covers availability modes (3), result types (up to 6) and day presets.
- **More options (sport list): horizontal scroll** that bleeds to the screen edges. Set the ScrollView to
  `marginHorizontal: -16` and the content to `paddingHorizontal: 16`, so the last visible chip is cut by
  the **physical** screen edge. Add a 24 pt right-edge fade from transparent to `bg` (`expo-linear-gradient`,
  `pointerEvents="none"`) and scroll the selected chip into view on mount.
- At font scale 1.5 and above, every `ChipRow` wraps.
- **Active filters summary.** Above results, show the applied filters as removable chips ("Futboll ×",
  with the `close` icon labelled "Hiq Futboll") followed by a tertiary "Pastro" button. A filter is never
  applied without being visible here.

### 6.5 Segmented control (`Segmented`)

Use it for 2–4 mutually exclusive **views** of the same data, for example "Sot · Nesër · Këtë javë" or
"Lista · Harta". Don't use it for filters with many values, and don't use it for navigation.
- Track: `sunken`, 1 px `borderStrong`, `radius.sm`, height 40 (44 hit), padding 2.
- Segment: equal width. Selected = `surface` fill with 1 px `text` border, `text600` 14 label. Unselected =
  transparent, `text500` 14 `textSecondary`.
- If any label doesn't fit on one line at the current font scale, use a `ChipRow` instead.
- `accessibilityRole="tablist"`, segments are `"tab"`.

### 6.6 List rows

Rows are `surface` blocks, at least 68 pt high (56 for single-line rows), padding 12 × 16, `divider`
between rows. The whole row is the tap target and has a pressed fill of `sunken`. A row has at most one
inline button on the right, and only if it is not the row's main action. Chevrons are not used: rows are
obviously tappable from context.

**Match row (`MatchRow`):**

```
┌───────┬──────────────────────────────────────┬────────────┐
│ 21:00 │ Sport Center Ulpianë                 │  3 vende   │
│ SOT   │ [⚽ Futboll] 5v5 · Prishtinë · 3 €    │ ■■■■■■■□□□ │
└───────┴──────────────────────────────────────┴────────────┘
```

| Slot | Content | Style |
|---|---|---|
| Left column, width 56 fixed | Start time "21:00", and below it a day label "SOT" / "NESËR" / "SHT 6" | `time` tabular. `dayLabel` in `textTertiary`, in `brand.700` when today. |
| Line 1 | Venue name, or the match title if there is no venue | `rowTitle`, `numberOfLines={2}` |
| Line 2 | Sport tag (6.9), format ("5v5", "BO1"), neighbourhood or city, price if set | `caption` `textSecondary`, items separated by " · " |
| Right column, min width 72 | Spots indicator (6.8) | Right-aligned |
| Overlay states | Cancelled: time struck through, whole row `textTertiary`, "Anuluar" badge on line 2. Live: "LIVE" badge replaces the day label. You're in: a `Confirmed` badge "Je brenda" replaces the spots indicator. | — |

Stacked layout (font scale ≥ 1.5 or width < 360): time and day on one line at the top ("21:00 · SOT"),
then line 1, line 2, and the spots indicator left-aligned at the bottom.
Accessibility label, read as one: "Sot 21:00, Sport Center Ulpianë, futboll 5v5, Prishtinë, 3 vende të
lira nga 10."

**Player row (`PlayerRow`):** avatar 40 (circle, initials fallback in display600 16 on `sunken`). Line 1
is the display name (`rowTitle`). Line 2 is "@username · Prishtinë". Line 3 is optional: up to 3 sport tags,
or the availability line "E lirë sonte 20:00–23:00". On the right, one `sm` secondary button ("Shto",
"Fto") or a status ("Ftuar ✓" as a Confirmed badge). Report and Block sit in the overflow menu
(`dots-horizontal`, 44 × 44), never as visible links on every row.

**Team row (`TeamRow`):** crest 40 × 40, `radius.sm`, `sunken` fill, with the team's initials (max 2) in
display700 18 `text`, and an 8 pt sport icon cut-out bottom-right. Line 1 is the team name. Line 2 is
"[sport tag] · 8/12 lojtarë · Tiranë". On the right, a status badge ("Verifikuar" Confirmed, "Në pritje"
Warning, or nothing). Roles appear as words ("Kapiten", "Lojtar"), never `OWNER`/`CAPTAIN`.

**Venue row (`VenueRow`):** thumbnail 56 × 56 `radius.sm` (photo per section 8, else `soccer-field` icon on
`sunken`). Line 1 is the venue name. Line 2 is "Ulpianë, Prishtinë · 1.2 km" (distance only when location is
granted). Line 3 is the surface and sports ("Bar artificial · Futboll, Futsal") plus "**4 ndeshje sot**" in
`textLink`, which opens the matches at that venue.

### 6.7 Status badges (`Badge`)

Height 22, `radius.sm`, padding 0 × 6, `badge` type (uppercase display600 13), optional 12 pt icon, gap 4.

| Badge | sq / mk / en | Style |
|---|---|---|
| Live | Po luhet / Во тек / Live | Solid `#C21F1A`, white text, 6 pt white dot pulsing (9) |
| Confirmed / you're in | Je brenda / Внатре си / You're in | Solid `#1C6B34`, white text, `check` icon |
| Verified team | Verifikuar / Верификуван / Verified | Solid `#1C6B34`, `shield-check-outline` |
| Pending | Në pritje / На чекање / Pending | Warning tint |
| Full | Plot / Полно / Full | Full tint |
| Cancelled | Anuluar / Откажано / Cancelled | Cancelled tint |
| Finished | Përfundoi / Завршен / Finished | `sunken` fill, `textSecondary` |
| Format, sport | 5v5, BO3 | Sport tag (6.9), not a status badge |

### 6.8 Spots-left indicator (`SpotsLeft`)

- **Text** (always): the count of free spots with plural rules (sq "1 vend / 3 vende", mk "1 место / 3
  места", en "1 spot / 3 spots"), in `text600` 14, coloured by status: Open (3+ free), Almost full (1–2
  free), Full (0, text "Plot", and when the match has a waitlist a second line "Lista: 4" in caption).
- **Slot bar** (capacity up to 14): one square per player slot, 6 × 6, `radius` 1, gap 2, laid out
  right-aligned. Taken = `text` (ink) filled. Free = 1 px outline in the status dot colour. It reads like a
  line-up board. At capacity 15 or more, a 4 pt-high bar 72 wide replaces it (ink fill proportional to
  taken, free part `neutral.300`).
- Screen readers: "3 vende të lira nga 10" (the bar itself is `accessible={false}`).

### 6.9 Sport tag (`SportTag`, replaces the coloured `SportBadge`)

Height 22, `radius.sm`, `sunken` fill, 14 pt sport icon plus the sport name in `caption` `text`, padding 0 × 6.
No colour. In dense lines the icon alone may be used (with `accessibilityLabel`) if the sport is also
filtered or named in the header.

### 6.10 Score and scoreboard block (`Scoreboard`)

```
  KF LAGJA        3 – 2        FC BREGU
  [crest]       PO LUHET 67'    [crest]
```

- Three columns: home (flex 1, centred), score (content width), away (flex 1, centred).
- Team short name: display600 16, uppercase, tracking 0.6, max 2 lines. Crest 40 above the name.
- Score: `score` style, tabular, en dash with thin spaces. A leading team is not highlighted by colour.
- Status under the score: Live badge plus the minute or period ("67'", "Q3", "Harta 2"), or "Përfundoi",
  or the kickoff time in `time` style when not started ("21:00").
- Block: `surface`, full width, 16 pt padding, `divider` top and bottom. Paper `bg` behind.
- Compact variant for fixture lists: a row 56 high with the team names in `rowTitle` and the score in
  display700 22 tabular on the right.
- Esports: the score is maps won, and a second caption line shows map scores ("Mirage 13–9 · Inferno 11–13").
- Disputed results add a Warning badge "Në kontestim" and are never shown as final.

### 6.11 Tab bar (`TabBar`)

- `surface` fill, `divider` top rule, height 56 + `Math.max(insets.bottom, 8)`. 4–5 tabs, equal width,
  each at least 44 pt.
- Icon 24 pt (MCI, section 7). Label `tab` style, always visible, one line.
- **Selected**: filled icon variant in `text` ink, label `text600` ink, plus a **3 × 24 pt `brand.500` bar
  at the top edge of the tab**, like a kit stripe. No tinted pill behind the icon.
- Unselected: outline icon and label in `textTertiary`. Pressed: icon scale 0.92.
- Tabs (the label must match the destination): Kryefaqja / Почетна / Home → Home. Ndeshjet / Натпревари /
  Matches → match list. Ekipet / Тимови / Teams → squads and teams. Kërko / Барај / Search → search.
  Profili / Профил / Profile → profile. Retire "Eksploro" as a tab name: Home *is* where you explore.
- `accessibilityRole="tablist"`, `maxFontSizeMultiplier={1.3}`.

### 6.12 Banners and toasts

**Inline banner (`Banner`)**, in the flow, at the top of the content under the header. Use it for
persistent conditions: offline, eligibility, an expiring invite, or a load error for one section.
- Tint background of the status, 4 pt left bar in the status fg colour, `radius.sm`, padding 12, 20 pt
  status icon, `body` text in `text`, optional tertiary action on its own line. Optional close button 44 × 44.
- It stays until the condition clears. One banner per screen, highest severity wins.

**Toast (`Toast`)** confirms something the user just did ("Ftesa u dërgua", "Je brenda").
- It slides down **under the header** (not from the bottom, which keeps it clear of the dev-menu zone and
  the keyboard). Inset 16 from the sides.
- `text` ink fill, white `bodyStrong`, `radius.sm`, 16 pt icon in white. Optional action in `brand.500`
  label text (5.27:1 on ink), e.g. "Zhbëj".
- Duration 4 s, or 6 s with an action. Swipe up to dismiss. One at a time.
- Announced with `AccessibilityInfo.announceForAccessibility`.
- Errors are never shown only in a toast. They appear inline next to the thing that failed.

### 6.13 Empty, loading and error states

**Empty state (`EmptyState`)**: left-aligned (not centred), inside the section where content would be.
- Optional 32 pt MCI icon in `textTertiary`. Title in `headline`. Body in `body` `textSecondary`, at most
  2 sentences. Then up to 2 buttons: one secondary plus one tertiary. A primary is allowed only when the
  empty state is the whole screen.
- Copy follows section 10.4. No illustrations, no mascots, no emoji.

**Loading (`Skeleton`)**: the skeleton mirrors the real row anatomy. For a match row that is a 40 × 22 time
block, two text bars at 60% and 40% width, and a 56 × 14 spots block. All are `sunken` with `radius` 2.
- Show it only if loading takes more than 300 ms (avoids flashes), with 3 rows by default.
- Pulse is opacity 1 → 0.55 → 1, 1000 ms, ease-in-out. With reduced motion there is no pulse.
- Never show a full-screen spinner except on the splash. Pull-to-refresh uses the native `RefreshControl`
  tinted `text`.

**Error state**: an `EmptyState` with the Error icon `alert-circle-outline` (in `#B3261E`), the specific
copy (10.4 or the mapped error code), and "Provo sërish". Scope it: if one section fails, only that section
shows the error. Neighbours keep their content (`Promise.allSettled`).

### 6.14 Dialogs and confirmations (`ConfirmDialog`)

- Centred, width = screen − 32 (max 400), `surface`, `radius.md`, padding 20, elevation 2 plus scrim.
- Title in `headline`, phrased as the question with the object named: "Ta anulosh ndeshjen e sontme në
  21:00?" Body in `body`: what happens and whether it can be undone ("10 lojtarët do të njoftohen. Kjo nuk
  kthehet mbrapsht.").
- Buttons: cancel (secondary) and confirm (primary, or **destructive** for removals). Place them side by
  side (cancel left, confirm right) only if both labels fit on one line at the current font scale in all
  locales. Otherwise stack them, confirm first and cancel second. The confirm label repeats the verb
  ("Anulo ndeshjen"), never "OK" or "Po".
- Required for: sign out, cancel match, leave or archive team, remove member, close registration and run
  draw, delete account (plus the password field), block user.
- Back gesture or tapping the scrim cancels. For destructive confirms, focus starts on the cancel button.

---

## 7. Icons

**Now: one family, `MaterialCommunityIcons` from `@expo/vector-icons`**, which the app already uses and
which is the only bundled set with sport glyphs. Rules:
- Use the `-outline` variant by default. Use the filled variant only for the selected tab and the selected
  state of toggles.
- Sizes: 24 (header, tab bar, empty state at 32), 20 (buttons, banners), 16 (chips, helper and error
  lines), 14 (sport tag), 12 (badges). Colour is always a text token or status fg, never `brand.500`
  except on primary buttons (where it is `onBrand`).
- Decorative icons set `accessible={false}`. Icon-only buttons need an `accessibilityLabel`.
- Use only the names on this allowlist, in `src/theme/icons.ts`, and lint against anything else:

| Concept | MCI name |
|---|---|
| Home / Matches / Teams / Search / Profile (tabs) | `home-outline` / `calendar-blank-outline` / `shield-outline` / `magnify` / `account-circle-outline` (filled variants when selected) |
| Back, disclosure, close, dropdown | `chevron-left`, `chevron-right`, `close`, `chevron-down` |
| Create, check, more | `plus`, `check`, `dots-horizontal` |
| Time, place, people | `clock-outline`, `map-marker-outline`, `account-multiple-outline` |
| Venue, pitch | `soccer-field` |
| Filter, share, notifications | `tune-variant`, `share-variant-outline`, `bell-outline` |
| Status | `alert-circle-outline`, `information-outline`, `check-circle-outline`, `lock-outline`, `wifi-off` |
| Safety | `flag-outline` (report), `account-cancel-outline` (block) |
| Teams, tournaments, referee, check-in | `shield-check-outline`, `tournament`, `whistle-outline`, `qrcode-scan` |
| Sports | `soccer`, `basketball`, `volleyball`, `tennis`, `table-tennis`, `run`, `swim`, `bike`, `gamepad-variant-outline` |

**Later: a custom EKIPA set** (SVG via `react-native-svg`) to replace the sport glyphs and the most visible
UI icons.
- **Grid:** 24 × 24 with a 2 pt safe margin (20 × 20 live area).
- **Stroke:** 1.75 pt centred, round joins, butt caps, no fills (selected state uses a 2.25 stroke rather
  than a fill).
- **Corners:** 2 pt radius on rectangles, sharp everywhere else. Geometric, drawn from pitch and court
  markings.
- **First 14 to draw:** football, futsal, basketball, volleyball, padel/tennis, table tennis, running,
  CS2/esports (crosshair, no Valve marks), pitch-with-halfway-line (venue), bib (spots / you're in),
  whistle (referee), kit shirt with number (team), bracket (tournament), QR check-in.

---

## 8. Photography

- **Where:** venue thumbnails (venue row, 1:1, 56 pt) and the venue detail header (3:2, full width, max
  220 pt high). The optional match detail inherits the venue photo. **Nowhere else**: not on Home, not on
  sport pickers, not in empty states. Remove the `assets/sports/*.jpg` hero images from the UI.
- **What:** the real local venue, shot in daylight or under its own floodlights, at eye level from the
  touchline or corner. It shows the surface, lines, goals or hoops and the enclosure, so people recognise
  the place when they arrive. People may appear small and unidentifiable. No posed players, no close-ups
  of balls, no stock.
- **Crop and treatment:** centre-weighted crop with the playing surface filling at least 60% of the frame.
  No filters, no duotone, no gradient overlays. Text is never placed on photos. `resizeMode="cover"`,
  `radius.sm`, `sunken` placeholder while loading, and a `soccer-field` icon fallback.
- **Rights:** photos are taken by EKIPA staff or supplied by the venue under a written licence. Record the
  source per venue (admin field). No faces of identifiable minors or players without consent.
- **Avatars:** user-uploaded, circle-cropped, with an initials fallback. No generated avatars.

---

## 9. Motion

Small and purposeful. All animations run on the native driver (`useNativeDriver: true`, or Reanimated if
added later). When `AccessibilityInfo.isReduceMotionEnabled()` is true, each animation below is replaced by
the listed alternative.

| Interaction | Property | Duration | Easing | Reduced motion |
|---|---|---|---|---|
| Press in (buttons, rows, chips) | bg colour swap; scale 1 → 0.98 for buttons only | 80 ms | `Easing.out(Easing.quad)` | Colour swap only |
| Press out | back to rest | 120 ms | `Easing.out(Easing.quad)` | Colour swap only |
| List item insert / remove | opacity 0 → 1 plus height expand (`LayoutAnimation` easeInEaseOut) | 180 ms | `Easing.bezier(0.2, 0, 0, 1)` | None |
| Spots count change (someone joined) | the changed slot square fills, and the number cross-fades | 200 ms | `Easing.out(Easing.cubic)` | Instant |
| **Join success** | the button morphs into a Confirmed badge "Je brenda", the slot square for you fills, plus `Haptics.notificationAsync(Success)` | 240 ms morph, slot 200 ms delayed 80 ms | `Easing.bezier(0.2, 0, 0, 1)` | Instant swap, haptic kept |
| Toast in / out | translateY −16 → 0 plus opacity | 200 ms in / 160 ms out | out-cubic / in-cubic | Opacity only |
| Dialog / sheet | scrim opacity, dialog opacity plus scale 0.98 → 1, sheet translateY | 200 ms | `Easing.bezier(0.2, 0, 0, 1)` | Opacity only |
| Header rule on scroll | opacity 0 → 1 | 120 ms | linear | Instant |
| Live dot | opacity 1 → 0.35 → 1 loop | 1600 ms | ease-in-out | Static dot |
| Skeleton | opacity 1 → 0.55 → 1 loop | 1000 ms | ease-in-out | Static |

Banned: bounce or overshoot springs, parallax, animated gradients, the sport-tint cross-fade, confetti,
looping animations other than Live and Skeleton, and anything over 300 ms except those two loops.

---

## 10. Voice and tone

### 10.1 Voice

We talk like the organiser in a good group chat: short, direct and specific, informal "ti" / "ти", never
cute. We say the time, the place and what to do. We don't sell, hype or apologise in long sentences.
Write standard Albanian that reads naturally in both Prishtina and Tirana (avoid strong Gheg or Tosk-only
words, e.g. "çfarë" not "çka", "tani" not "hiç"). Write standard Macedonian. Write plain international
English.

| Do | Don't |
|---|---|
| Lead with the fact: "Sonte 21:00 · 3 vende." | Lead with a feeling: "Gati për aksion?" |
| Name the fix: "Emri i ekipit është i zënë. Provo një tjetër." | Generic failure: "Veprimi me ekipin dështoi. Rifresko dhe provo përsëri." |
| Use words for states: "Kapiten", "Në pritje". | Show enums: `CAPTAIN`, `OPEN`, `GOLD_I`. |
| Verb-first buttons: "Bashkohu", "Krijo ndeshje". | Vague buttons: "Vazhdo", "OK", "Dërgo" for everything. |
| Say what happens: "10 lojtarët do të njoftohen." | Hide consequences behind "A je i sigurt?" |
| Use local time and city: "Sot 21:00, Prishtinë." | Use timezones and countries: "(ora e Shkupit)", "Maqedonia e Veriut" as a footer. |
| Use the user's words: "ndeshje", "fushë", "ekip". | Use developer or loan words: "API", "casual", "aktivitet" for a sport. |

### 10.2 Key moments

| Moment | sq | mk | en |
|---|---|---|---|
| Joined | Je brenda. Sonte 21:00 · Sport Center Ulpianë. | Внатре си. Вечерва 21:00 · Спортски центар Аеродром. | You're in. Tonight 21:00 · Ulpiana Sports Centre. |
| Waitlist | Je i 2-ti në listë. Të njoftojmë nëse lirohet vendi. | Втор си на листата. Ќе те известиме ако се ослободи место. | You're 2nd on the waitlist. We'll tell you if a spot opens. |
| Match created | Ndeshja u krijua. Ndaje lidhjen që të mbushet. | Натпреварот е направен. Сподели го линкот за да се пополни. | Game created. Share the link to fill it. |
| Disabled reason (no sport) | Shto një sport në profil për të krijuar ekip. | Додај спорт во профилот за да направиш тим. | Add a sport to your profile to create a team. |
| Disabled reason (licence) | Për ekip zyrtar të duhet licencë kapiteni ose rangu Gold I në futboll. | За официјален тим ти треба капитенска лиценца или ранг Gold I во фудбал. | An official team needs a captain licence or Gold I rank in football. |

### 10.3 Grammar and formatting

Use sentence case everywhere. No exclamation marks except in "Je brenda!"-type successes, and at most one
per screen. Use numbers as digits ("3 vende"). Dates: sq "e shtunë, 6 dhjetor", mk "сабота, 6 декември",
en "Saturday 6 December". Relative days: Sot / Nesër, Денес / Утре, Today / Tomorrow. Currency follows the
city: "300 den" in Skopje, "3 €" in Prishtina, "400 L" in Tirana.

### 10.4 Empty-state and error copy (required set)

Placeholders: `{city}`, `{filter}`, `{n}`. Each entry gives the title, then the body, then [buttons].

**No matches tonight (Home or Matches, filtered to the user's city and today)**
- sq: **Sonte ende s'ka ndeshje në {city}.** Krijo një ndeshje dhe dërgoje lidhjen në grupin tënd në Viber
  ose WhatsApp. Ose shiko çfarë ka nesër. [Krijo ndeshje] [Shiko nesër]
- mk: **Вечерва сè уште нема натпревари во {city}.** Направи натпревар и испрати го линкот во групата на
  Viber или WhatsApp. Или види што има утре. [Направи натпревар] [Види утре]
- en: **No games in {city} tonight yet.** Start one and send the link to your Viber or WhatsApp group. Or see
  what's on tomorrow. [Create a game] [See tomorrow]

**Search with no results (name the filter that removes the most results; needs `relaxedCounts`)**
- sq: **Asnjë ndeshje me këta filtra.** Filtri «{filter}» i ngushton më së shumti. Pa të ka {n} ndeshje këtë
  javë. [Hiq «{filter}»] [Pastro filtrat]
- mk: **Нема натпревари со овие филтри.** Филтерот „{filter}“ најмногу ги стеснува резултатите. Без него
  има {n} натпревари оваа недела. [Тргни „{filter}“] [Исчисти ги филтрите]
- en: **No games match these filters.** "{filter}" is narrowing it the most. Without it there are {n} games
  this week. [Remove "{filter}"] [Clear filters]
- Fallback when no count is available: sq "Provo një qytet tjetër ose zgjidh «Të gjitha» te sporti." /
  mk "Пробај друг град или избери „Сите“ кај спортот." / en "Try another city or pick "All" for sport."

**No team yet**
- sq: **Ende s'je në asnjë ekip.** Kërkoji kapitenit një ftesë — të gjen me @emrin e përdoruesit. Nëse ke
  licencë kapiteni, krijo ekipin vetë. [Kopjo @emrin tim] [Si funksionojnë ekipet?]
- mk: **Сè уште не си во тим.** Побарај покана од капитенот — може да те најде по @корисничкото име. Ако
  имаш капитенска лиценца, направи тим сам. [Копирај го моето @име] [Како функционираат тимовите?]
- en: **You're not on a team yet.** Ask your captain for an invite — they can find you by @username. If you
  have a captain licence, create the team yourself. [Copy my @username] [How do teams work?]

**No tournaments**
- sq: **Tani s'ka turne të hapur në {city}.** Turneu shfaqet këtu sapo organizatori hap regjistrimet.
  Ndërkohë shiko qytetet e tjera. [Shiko të gjitha qytetet]
- mk: **Моментално нема отворени турнири во {city}.** Турнирот ќе се појави тука штом организаторот ќе ги
  отвори пријавите. Дотогаш погледни ги другите градови. [Сите градови]
- en: **No open tournaments in {city} right now.** A tournament shows up here as soon as the organiser opens
  registration. Meanwhile, check the other cities. [See all cities]

**No friends**
- sq: **Ende s'ke miq këtu.** Gjej me @emër ata me të cilët luan zakonisht, ose dërgoju lidhjen tënde në
  Viber a WhatsApp. [Kërko lojtarë] [Ndaj lidhjen]
- mk: **Сè уште немаш пријатели тука.** Најди ги луѓето со кои обично играш по @име, или испрати им го
  твојот линк на Viber или WhatsApp. [Барај играчи] [Сподели линк]
- en: **No friends here yet.** Find the people you usually play with by @username, or send them your link on
  Viber or WhatsApp. [Find players] [Share link]

**Offline / network error** (as a Banner when cached content exists, as an EmptyState when not. Drop the
second sentence if nothing is cached.)
- sq: **S'ka lidhje me internetin.** Kontrollo Wi-Fi-n ose internetin mobil. Ndeshjet që ke hapur më parë
  mbeten të dukshme. [Provo sërish]
- mk: **Нема интернет конекција.** Провери го Wi-Fi или мобилниот интернет. Натпреварите што веќе ги отвори
  остануваат видливи. [Обиди се повторно]
- en: **You're offline.** Check Wi-Fi or mobile data. Games you already opened stay visible. [Try again]

**Generic action failed** (only when no specific error code maps. The title names the action whenever
possible: "Nuk u bashkove dot." / "Не успеа приклучувањето." / "Couldn't join.")
- sq: **Nuk u krye.** Diçka shkoi keq nga ana jonë, jo nga ti. Ato që shkrove janë ende këtu — provo sërish
  pas pak. [Provo sërish]
- mk: **Не успеа.** Нешто тргна наопаку кај нас, не кај тебе. Тоа што го внесе е сè уште тука — обиди се
  повторно за малку. [Обиди се повторно]
- en: **That didn't go through.** Something went wrong on our side, not yours. What you entered is still
  here — try again in a moment. [Try again]

All sq and mk copy in this section needs a review by one native speaker from each of Tirana, Prishtina
and Skopje before release (HUMAN). Add the strings to `packages/i18n` in all three locales.

---

## 11. Admin site style (`apps/admin`)

A calm, dense operations tool. It shares the brand colour, the fonts and the status colours, but **not**
the phone app's posters, kit tags or large display type.

- **Scheme:** light only, `color-scheme: light`. Canvas `#FFFFFF`, sidebar and table header `#F5F3EE`,
  dividers `#D6D1C6`, control borders `#857E72`, text `#17150F` / `#4A463E` / `#635E54`. Remove the
  radial and linear gradients, `.ambient` blobs, glowing `.eyebrow-dot` and all purple (`--accent
  #a78bfa`).
- **Fonts:** `next/font/google` `IBM_Plex_Sans` (400/500/600), `Fira_Sans_Extra_Condensed` (600/700) and
  `IBM_Plex_Mono` (400), each with `subsets: ["latin", "latin-ext", "cyrillic"]`. Body Plex 14/20. Page
  title Fira 600 24/28. KPI numbers Fira 700 28/32, tabular. IDs, codes and timestamps in Plex Mono 13.
- **Layout:** left sidebar 232 px (section links in Plex 500 14, active link = ink text plus a 3 px
  `#F2541B` left bar). Top bar 56 px with the environment label (a "STAGING" badge in Warning tint on
  non-production), locale switch (full names "Shqip / Македонски / English") and the signed-in admin.
  Content padding 24, fluid width.
- **Tables are the main component:** row height 40 (32 in compact mode), sticky header, hairline row
  dividers, no zebra stripes, numbers right-aligned and tabular, row hover `#F5F3EE`, selected row
  `#FFF0E8` with a 2 px brand left bar. Filters sit in a toolbar above the table, and pagination with a
  total count sits below it.
- **Controls:** `radius` 4 everywhere, 8 for dialogs. Buttons 36 px high. **One orange primary per
  page.** Everything else is secondary (ink outline) or tertiary (link `#B23A0C`). Focus `outline: 2px
  solid #F2541B; outline-offset: 2px`. Disabled follows the mobile rule (dashed border plus reason in a
  `title` tooltip **and** visible helper text).
- **Destructive operations** (ban, delete, revoke licence, override result) open a dialog that states
  the consequence and requires a typed confirmation of the username or team name plus a reason field.
  These are written to the audit log, and the UI shows a link to the audit entry afterwards.
- **Status:** same badge colours and words as mobile (6.7), at 12 px.
- **Charts** (if any): ink and greys, with `#F2541B` only for the highlighted series. No gradients.
- **Copy:** neutral and exact ("Licenca u revokua për @driton (futboll). Arsyeja: …"). No marketing.

---

## 12. Home screen content rule

Home answers one question: **"What can I play, and when?"** There is no slogan, hero, sport photo or
"Eksploro" CTA. The header shows the city switcher (6.1) and the notifications bell.

Order, top to bottom:

1. **Banners** (only if present): offline, verify your email, a pending team invite. Max one.
2. **Your next match** (only if the user has joined one in the next 7 days): a "ticket" block with
   `brand.100` fill, `radius.md`, padding 16. It holds the day and time in `time` style, venue in
   `rowTitle`, "Futboll 5v5 · 9/10" in caption, and two `sm` buttons: secondary "Udhëzimet" (opens maps)
   and tertiary "Ndaj". This is the only tinted block on Home. With multiple upcoming matches, show the
   soonest plus a "+2 të tjera" link.
3. **Tonight in {city}** (`sectionLabel` "SONTE NË PRISHTINË", with "Të gjitha ({n})" on the right): up to
   **5 `MatchRow`s** that start between now and 04:00 and have at least 1 open spot, sorted by start time.
   Full matches are left out here. Then a `ChipRow` with at most 4 quick filters (sports the user plays, plus
   "5v5"), which act on this section only. If there are no rows, show the "No matches tonight" empty state
   (10.4).
4. **This week** (`sectionLabel`): up to 3 more rows from tomorrow onwards, then "Shiko të gjitha".
5. **Shortcuts**, as a plain list of `56 pt` rows with icon plus label, not big buttons: "Krijo ndeshje",
   "Fushat në {city}", "Ekipi im" (or "Gjej ekip"), "Turnetë". The primary action on Home is "Krijo"
   (create match) as a text button in the header, not a FAB (dev-menu zone, 4.3).

Above the fold on iPhone SE (667 pt): header, the next-match ticket (or, if none, the section label) and at
least 3 match rows. The first meaningful paint is the skeleton of section 3, never a blank screen. The city
comes from the profile, or from the city sheet on first launch. It is never inferred silently from GPS.

---

## 13. Brand protection and governance

- **Name and mark:** "EKIPA" is always written in capitals as the wordmark, and as "EKIPA" in running text
  in all locales (no Cyrillic transliteration "ЕКИПА" as the brand name). The interim app icon is a
  `#F2541B` square with an ink "E" in Fira Sans Extra Condensed 700, sitting on a thin white halfway line.
  A designed logo is out of scope for this document (HUMAN). Check trademark availability for "EKIPA" in
  AL, XK and MK, plus EUIPO, before any paid marketing (HUMAN).
- **Third-party marks:** no club crests, league or federation logos (FSHF, FFK, FFM, UEFA) and no
  Counter-Strike or Valve artwork. Game names appear as plain text only. Team crests are generated
  initials (6.6) until user-uploaded crests have moderation.
- **Neutrality:** no flags, national symbols or national colour pairings (red/black, red/yellow,
  blue/gold) in UI, marketing or app-store screenshots. Cities, not countries, are the unit.
- **Enforcement in code:** `tokens.ts` is the only file that contains hex values. Add a lint or Jest check
  that fails on any `#[0-9A-Fa-f]{3,8}` literal in `apps/mobile/src/**` outside `src/theme/tokens.ts`
  (there are 36 hard-coded `#A78BFA` today). Add a check for `borderRadius: 999` and `opacity` used on
  disabled styles. Contrast test as in 2.7.
- **Review:** every new screen is checked against the "Never" list (section 1) and screenshotted on an
  iPhone SE at default and 200% text size in sq and mk before merge.

### Token file shape (for `apps/mobile/src/theme/tokens.ts`)

```ts
export const color = {
  bg: "#F5F3EE", surface: "#FFFFFF", sunken: "#EBE8E1",
  divider: "#D6D1C6", borderStrong: "#857E72",
  text: "#17150F", textSecondary: "#4A463E", textTertiary: "#635E54",
  textInverse: "#FFFFFF", textLink: "#B23A0C",
  brand: { 50: "#FFF0E8", 100: "#FFE1D3", 500: "#F2541B", 600: "#E04C16", 700: "#B23A0C", 800: "#9C330A" },
  onBrand: "#17150F", inkPressed: "#2B2822", neutral300: "#B4AEA3",
  status: {
    open:       { fg: "#1C6B34", tint: "#E2F0E5", dot: "#238443" },
    almostFull: { fg: "#7A4E00", tint: "#FBEFD0", dot: "#A36F00" },
    full:       { fg: "#4A463E", tint: "#EBE8E1", dot: "#857E72" },
    live:       { fill: "#C21F1A", on: "#FFFFFF" },
    confirmed:  { fill: "#1C6B34", on: "#FFFFFF" },
    cancelled:  { fg: "#635E54", tint: "#EBE8E1" },
    error:      { fg: "#B3261E", tint: "#FBE6E4", fill: "#B3261E", fillPressed: "#8F1E18", on: "#FFFFFF" },
    warning:    { fg: "#7A4E00", tint: "#FBEFD0" },
    success:    { fg: "#1C6B34", tint: "#E2F0E5" },
    info:       { fg: "#1D5A9E", tint: "#E3ECF7" },
  },
  scrim: "rgba(23,21,15,0.48)",
} as const;

export const space = { 0: 0, 1: 4, 2: 8, 3: 12, 4: 16, 5: 20, 6: 24, 8: 32, 10: 40, 12: 48, 16: 64 } as const;
export const radius = { sm: 4, md: 10, full: 9999 } as const; // full: avatars and dots only
export const touch = { min: 44 } as const;
export const devMenuZone = { width: 72, height: 72 } as const; // bottom-right, keep free of small controls
```
