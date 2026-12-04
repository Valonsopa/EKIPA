# src/theme — the EKIPA design system (mobile)

The binding visual spec is `docs/design/brand-and-ui.md`. This folder is its one implementation. Import
everything from `src/theme` (the `index.ts` here):

```ts
import { Screen, Button, TextField, MatchRow, color, space } from "../theme";
```

## The rule

**No hard-coded colours, font sizes, font families, font weights or spacing in screens.**

- Colours come from `color` / `textColor` in `tokens.ts`. `tokens.ts` is the only file with hex values;
  `src/theme/__tests__/noHexColours.test.ts` fails on a hex literal anywhere else. Files that predate the
  design system are listed in `hexColourAllowlist.ts`; remove a file from that list when you rebuild it
  (the test fails on stale entries, so the list only shrinks).
- Text is always `AppText` with a `variant` from the type scale. Never set `fontSize`, `fontFamily` or
  `fontWeight` yourself; the variant picks the family per weight and caps `maxFontSizeMultiplier`.
- Spacing is `space[1..16]` (4-pt scale). Radius is `radius.sm` (4) or `radius.md` (10); `radius.full` is for
  avatars and status dots only. Never 999 pills, never `opacity` for disabled.
- Icons are `<Icon name="..." />` with a name from `icons.ts`. Never import `@expo/vector-icons` in a screen.
- Every user-facing string comes from `@ekipa/i18n` in sq, mk and en (shared component strings live under
  `copy.<locale>.ui`).
- No sport colours. A sport is `SportTag` (icon + name). Sport filters are local state on each screen.

## What to use for what

| Need | Use | Notes |
|---|---|---|
| A screen | `Screen` | Paper background, dark status bar, fixed `ScreenHeader` outside the scroll view (pass `header={{ title, back, rightAction }}`), screen padding, bottom padding above the tab bar (`bottom="tabBar"`) or the home indicator (`bottom="safeArea"`), `keyboardAvoiding` for forms, `footer` for a sticky action. |
| Header only | `ScreenHeader` | Tab roots: `title` only. Sub-screens: `back={{ onPress, accessibilityLabel: fill(ui.backTo, { parent }) }}`. One `rightAction` (icon or text such as "Create"). Never a floating bottom-right control (dev-menu zone `devMenuZone`). |
| Text | `AppText variant="..." color="..."` | Variants: `score`, `kitNumber`, `title`, `headline`, `time`, `scoreCompact`, `wordmark`, `sectionLabel`, `teamShort`, `crestInitials`, `avatarInitials`, `rowTitle`, `bodyLarge`, `body`, `bodyStrong`, `button`, `label`, `labelStrong`, `caption`, `badge`, `dayLabel`, `tab`, `tabSelected`. |
| An action | `Button variant="primary \| secondary \| tertiary \| destructive \| destructiveSecondary"` | Max one primary per screen. If `disabled`, always pass `disabledReason` (shown under the button and read as the hint). Keep form submit buttons enabled and show field errors instead. `loading` + `loadingLabel` ("Joining…"). |
| A text input | `TextField` | Label always visible, `helper` states the format before typing, `error` replaces it, `optional` adds "(optional)", `maxLength` adds the counter, `secureTextEntry` adds the show/hide button. Placeholders are examples ("e.g. FC Lagja"), never labels. |
| Filters | `ChipRow` (or a single `FilterChip`) | Wraps for ≤ 6 options, scrolls (bleeding to the screen edge with a fade) for more, always wraps at large text. Selected = ink + check. |
| 2–4 views of the same data | `SegmentedControl` | Not for filters or navigation. |
| A list | `ListRow`, `MatchRow`, `PlayerRow`, `TeamRow`, `VenueRow` | White rows on paper, no cards, no chevrons. Put them in a full-width block (negative margin of the screen padding) with a `SectionHeader` above. |
| Spots / status | `SpotsLeft`, `StatusBadge` | Always a word or number, never colour alone. |
| Scores | `Scoreboard` (`compact` for fixture lists) | Uses `formatScore` ("3 – 2"). |
| Persistent condition (offline, verify email) | `Banner` | One per screen. Field-level or inline notes: `InlineMessage`. |
| Nothing to show | `EmptyState` | Left-aligned. Copy from spec 10.4. |
| Loading | `LoadingState` | Skeleton rows after 300 ms. No full-screen spinners. |
| Failed load | `ErrorState` | Specific message + "Try again". Scope it to the section that failed. |
| Confirming a destructive step | `ConfirmDialog` | Title is the question with the object named; confirm repeats the verb. |
| Bottom navigation | `TabBar` with `mainTabs(locale)` | Handles the bottom inset. |
| Sport | `SportTag`, `sportIconName(slug)` | Monochrome. |
| Plurals, placeholders | `pluralCategory`, `fill`, `spotsText` | CLDR rules for sq/mk/en. |
| Motion | `usePressScale`, `useOpacityLoop`, `useReducedMotion`, `useLargeText` | Native driver only; every animation has a reduced-motion fallback. |

## Fonts and safe areas

`App.tsx` wraps the app in `SafeAreaProvider` and a font gate (`useAppFonts`): a plain paper view until
Fira Sans Extra Condensed and IBM Plex Sans load, then `FontsReadyProvider`. A failed or slow (> 4 s) load
falls back to system fonts and never blocks the app. Read insets with `useSafeAreaInsets()`; never hard-code
20, 44, 47 or 59.

## Deprecated (removed by the screen rebuild)

`sportTheme.tsx` (`useSportTheme`, `SPORT_THEMES`, `getSportTheme`, `SportSelector`, `SportIcon`,
`SportBadge`, `AppCard`, `SportThemeBackdrop`) and `components.tsx` (`PrimaryButton`, `ThemedInput`,
`Avatar`, `ActivityCard`, `PlayerCard`, `TeamCard`, `BottomNavigation`) are thin adapters so the current
screens compile. They no longer recolour anything by sport. `tokens.legacyDark` and the `StatusBand` in
`App.tsx` exist only for them. When the last screen moves to `Screen`, delete those files, `legacyDark`, and
the empty `hexColourAllowlist.ts` entries.

## Tests

`src/theme/__tests__`: contrast of every spec pair (`contrast.test.ts`), component behaviour and 44 pt touch
targets (`components.test.tsx`), the icon allowlist (`icons.test.ts`) and the hex-colour check
(`noHexColours.test.ts`).
