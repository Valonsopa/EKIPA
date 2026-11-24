# Mobile sport-theme redesign

- **Feature ID:** `mobile-sport-theme-redesign`
- **Status:** `implementing`
- **Roadmap:** Stage A foundation, cross-cutting mobile UX
- **Owners:** Mobile
- **Source:** User-provided `EKIPA_AI_Implementation.md` and its eight-screen reference image

## Summary

Refresh the existing Expo mobile app with a sport-neutral EKIPA identity, persistent multi-sport browsing themes, real catalog-backed imagery, reusable UI components, and a five-item authenticated bottom navigation. Keep the current API-driven authentication, profile, search, casual-match, casual-squad, and official-team behavior intact.

The design uses the supplied image for composition and sport photography, while following the written brief's dark surfaces and sport-specific color tokens. It does not add feed, venue, tournament, rank, or profile-photo data that the current API does not provide.

## Actors

- Authenticated EKIPA player browsing sports, players, matches, squads, teams, and their profile
- Unauthenticated player using existing registration, email verification, login, and password recovery
- EKIPA API and existing localized activity catalog
- Google and Apple identity providers; integration is blocked until provider/backend configuration exists

## Source and current implementation

- Expo React Native app and conditional screen routing: `apps/mobile/App.tsx`
- Existing screens: `apps/mobile/src/auth/AuthScreen.tsx`, `src/search/PlayerSearchScreen.tsx`, `src/matches/MatchScreen.tsx`, `src/squads/CasualSquadScreen.tsx`, `src/teams/OfficialTeamScreen.tsx`, and `src/profile/ProfileScreen.tsx`
- Existing secure opaque-token session storage and API calls: `apps/mobile/src/api.ts`
- Existing activity catalog and translations: `services/api/src/main/resources/db/migration/V1__activity_catalog.sql`
- No Google/Apple SDK, provider callback, federated-auth API endpoint, profile-photo field, activity-history endpoint, or team-rank field exists in the current implementation.
- Official-team membership and roster permissions are implemented in the existing API and must remain authoritative.

## Requirements

### Functional requirements

1. Centralize sport themes by stable IDs and map current activity slugs, including CS2, table tennis, and padel aliases. Unknown activities use the All-sports theme.
2. Provide the specified accent/tint values for All, football, basketball, volleyball, tennis, running, esports, swimming, and cycling.
3. Persist the user's browsing sport with the existing Expo SecureStore mechanism. Theme changes update visual state without remounting a screen or resetting its forms.
4. A selected sport filters relevant catalog, player, match, squad, or team results where the corresponding screen supports that filter. All-sports views preserve per-sport card accents.
5. Apply the theme to the authenticated navigation, selectors, actions, badges, cards, and subtle animated backdrop; use a reduced-motion fallback.
6. Provide the authenticated Home, Explore/Search, Matches, Teams, and Profile navigation tabs. Keep the existing casual-squad and account-management entry points reachable.
7. Reuse themed activity/player/team cards, input, button, avatar fallback, badge, selector, and navigation components. Use bundled sport-specific photos and a neutral silhouette when no user photo exists.
8. Retain the current email/password, registration, verification, reset, secure session, privacy, eligibility, capacity, invitation, and roster rules.
9. Add password visibility control and keyboard-aware authentication layout.
10. Do not expose Google/Apple buttons as if they work. Document the required provider IDs, native capabilities, redirects, backend token verification/account-linking, and production secrets; live provider auth remains unverified until the end-to-end setup is implemented and tested.

### Non-functional requirements

1. Privacy: do not fabricate profile images, city, availability, rankings, or team history.
2. Security: preserve opaque-token storage and server-side authorization; never add provider secrets to the mobile bundle.
3. Consistency: keep existing API filters and permission checks as the source of truth.
4. Localization: user-facing navigation, theme-storage errors, and password visibility are localized in sq/mk/en.
5. Accessibility: use labels and selected states in addition to color; keep controls touch-sized, readable, keyboard-scrollable, and responsive.

### Non-goals

- New backend endpoints, database schema, or provider-auth integrations without a reviewed contract and configuration
- Fake social feed, nearby-location, ratings, rankings, or activity-history data
- Changing authentication, team permissions, match capacity, invitations, or profile privacy behavior

## Acceptance criteria

| ID | Scenario | Expected result | Evidence required |
|---|---|---|---|
| AC-01 | Browse all listed sport themes and an unknown activity | Correct accents/tints resolve; unknown IDs safely use All | Theme registry check and mobile bundle |
| AC-02 | Change sport while a screen has form input | Theme/filter update without clearing other form fields | Manual mobile verification |
| AC-03 | Restart after choosing a sport | Last browsing preference is restored; storage failures are visible | Device verification and SecureStore error state |
| AC-04 | Select a single sport for match/search/team browsing | API request uses the selected sport filter; unrelated results are excluded | Existing API calls inspected and mobile interaction test |
| AC-05 | Navigate between Home, Search, Matches, Teams, and Profile | Each tab opens its existing API-backed screen; existing actions remain reachable | Mobile smoke test and typecheck |
| AC-06 | Use auth forms with the keyboard open and toggle password visibility | Forms remain scrollable; visibility control is accessible; auth calls remain unchanged | Mobile interaction test |
| AC-07 | Use a player/team without a profile image | Neutral silhouette/avatar and sport crest are shown; no fake photo is presented | Mobile UI verification |
| AC-08 | Google/Apple provider setup is absent | No false-success button; exact blockers and setup steps are documented; provider sign-in remains explicitly unverified | Auth setup runbook |

## Architecture gate

- **API contract impact:** None. Current search and match endpoints remain the source of result data; no provider endpoint exists.
- **Database/migration impact:** None. Browsing preference uses existing local SecureStore; no account setting is implied.
- **Transaction/invariant impact:** None. Preserve existing server-owned match/team invariants.
- **Mobile impact:** New `src/theme` components, an authenticated Explore surface, persistent theme context, route shell, and redesign of existing screens.
- **Privacy/security impact:** Local preference contains only a sport ID. Do not infer location or create profile images. Provider auth remains blocked pending server validation and platform setup.
- **External dependencies and gates:** `@expo/vector-icons` supplies real sport/navigation icons. Demo sports photography is bundled from Unsplash under its [published license](https://unsplash.com/license), which permits free commercial and non-commercial use without required attribution. OAuth credentials, Apple capability, redirects, provider SDKs, and backend token verification are not configured.
- **ADR impact:** No change to the modular-monolith ADR.

## Contract notes

No OpenAPI changes. Mobile filters continue using existing activity IDs and current search/match endpoints. Federated authentication must first receive an API contract and security review.

## Verification

- `npm run typecheck`
- `npm run export:android --workspace @ekipa/mobile`
- Manual: every registry entry and unknown fallback, persistence/restart, filters, back/tab navigation, form-state retention, reduced motion, narrow/wide layouts, keyboard, and empty/loading/error states.
- API tests are not changed by this presentation-only slice; existing API authorization/filter behavior remains unchanged.

## Risks and open decisions

- API data currently has no user image or official-team rank/history. The UI must use neutral silhouettes and avoid implying these records exist.
- Google/Apple auth cannot be completed until the native provider configuration and server token-validation/account-linking contract are approved.
- Device-level reduced-motion, SecureStore restart, voice-over, and visual-layout testing requires a configured simulator/device.

## Implementation status

Initial status:

- Code: redesign implemented; device-level acceptance remains open
- Tests: `npm run typecheck` and `npm run export:android --workspace @ekipa/mobile` pass
- Contract: unchanged
- Migration: unchanged
- Manual mobile checks: pending; no Android device/emulator is available in this environment
