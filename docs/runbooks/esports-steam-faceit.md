# Esports: Steam linking, FACEIT stats and the identity-verification switch

Covers AC-21 (Steam linking through Steam's official OpenID 2.0 sign-in), AC-22 (FACEIT stats that are never
invented) and AC-23 (identity verification switched off until the legal review is done).

## Environment variables

| Variable | Default | Effect |
| --- | --- | --- |
| `APP_PUBLIC_BASE_URL` | empty (production); `http://localhost:8080` in the `dev` profile | Public address of this API, e.g. `https://api.ekipa.example`. Steam sends the browser back to `<APP_PUBLIC_BASE_URL>/v1/steam/openid/return` and uses it as the OpenID realm. Empty: Steam linking is switched off (`available: false`, and starting a link answers 503 `STEAM_UNAVAILABLE`). |
| `APP_FACEIT_API_KEY` | empty | FACEIT Data API **server-side** key. Empty: `GET /v1/me/faceit` answers `status: UNAVAILABLE, reason: NOT_CONFIGURED`. Keep it in the server's secret store; never commit it or put it in the app. |
| `APP_IDENTITY_VERIFICATION_ENABLED` | `false` | Feature flag for identity verification. Leave it `false`. Even `true` does nothing today: no identity provider is integrated, so the endpoints still answer 503 `IDENTITY_VERIFICATION_UNAVAILABLE`. |

Steam's OpenID sign-in needs **no Steam key**. A Steam Web API key (for profile names and avatars) is not used yet;
when profile data is added it will come from its own environment variable, documented here.

Other settings live in `services/api/src/main/resources/application.yml` (`app.steam.*`, `app.faceit.*`):

- `app.steam.app-redirect-uri` (`ekipa://steam-link`): where the browser returns to the app when the app does not say.
- `app.steam.allowed-app-redirect-prefixes` (`ekipa://`; the `dev` profile also allows `exp://` for Expo Go): the
  app may only ask to be sent back to an address that starts with one of these.
- PROPOSED timings: a started link works for 10 minutes (`link-attempt-ttl`); Steam's `openid.response_nonce` may be
  at most 5 minutes old (`nonce-max-age`); Steam must answer `check_authentication` within 5 seconds (`http-timeout`).
- PROPOSED FACEIT timings: 3 second timeout (`timeout`); answers cached 5 minutes (`cache-ttl`); when FACEIT fails,
  the last real answer is shown as `STALE` with its time for up to 24 hours (`stale-max-age`).

## How Steam linking works

1. The app calls `POST /v1/me/steam/link` with its return address (`appRedirectUri`). The server stores a single-use
   random state (only its SHA-256) and answers Steam's sign-in URL.
2. The app opens that URL with `expo-web-browser` (`openAuthSessionAsync`). The user signs in **on Steam's own page**;
   EKIPA never asks for or sees a Steam password.
3. Steam sends the browser to `/v1/steam/openid/return?state=...&openid.*=...`. The server
   - uses the state once (a replayed response is refused),
   - checks the response itself: `openid.mode=id_res`, the OpenID 2.0 namespace, the exact `return_to`, Steam's
     `op_endpoint`, a `https://steamcommunity.com/openid/id/<SteamID64>` claimed ID equal to `identity`, that
     `op_endpoint, claimed_id, identity, return_to, response_nonce, assoc_handle` are all signed, and that the
     `response_nonce` is fresh and has never been seen before,
   - asks Steam to confirm it with `check_authentication` against `https://steamcommunity.com/openid/login`, and
   - only after Steam answers `is_valid:true` stores the SteamID64. One Steam account per user and one user per
     Steam account (enforced by the database too).
4. The browser is redirected to the app: `?status=linked`, `?status=cancelled` or `?status=error&code=<code>`.

| `code` | Meaning |
| --- | --- |
| `STEAM_UNAVAILABLE` | `APP_PUBLIC_BASE_URL` is not set. |
| `STEAM_ALREADY_LINKED` | The user already has a Steam account; unlink it first. |
| `STEAM_ACCOUNT_IN_USE` | That Steam account is linked to another EKIPA user. |
| `STEAM_LINK_INVALID` | Unknown, already used or tampered response (wrong return URL, unsigned fields, old or reused nonce, ...). |
| `STEAM_LINK_EXPIRED` | The link was started more than `link-attempt-ttl` ago. |
| `STEAM_VERIFICATION_FAILED` | Steam did not confirm the response, failed or timed out. |
| `STEAM_REDIRECT_NOT_ALLOWED` | The app asked for a return address outside `allowed-app-redirect-prefixes` (HTTP 400 when starting). |

## Development setup (for the HUMAN check)

Steam's sign-in page must be able to send **the phone's browser** back to the API, so `localhost` does not work on a
phone. Use the computer's LAN address (or a tunnel):

1. Start PostgreSQL (`docker compose -f infra/docker-compose.yml up -d`).
2. Start the API with the `dev` profile and your LAN address, e.g. (PowerShell)
   `$env:APP_PUBLIC_BASE_URL="http://192.168.1.20:8080"; mvn -Dspring-boot.run.profiles=dev -f services/api/pom.xml spring-boot:run`.
3. Start the app with the same address: `$env:EXPO_PUBLIC_API_URL="http://192.168.1.20:8080"; npm run start --workspace @ekipa/mobile`, and open
   it in Expo Go (return address `exp://.../--/steam-link`, allowed in `dev`) or a development build (`ekipa://steam-link`).
4. Profile → "Esports: Steam and FACEIT" → **Link Steam**. Sign in on Steam's page. The app shows "Your Steam account
   is linked." and the SteamID64.
5. Without `APP_FACEIT_API_KEY`, the FACEIT section says the stats are unavailable (not configured). With a key, a
   Steam account that has no FACEIT CS2 profile shows "FACEIT has no CS2 data for this Steam account." No numbers are
   ever shown that FACEIT did not send.

## Identity verification (AC-23)

`GET` and `POST /v1/me/identity-verification` answer 503 `IDENTITY_VERIFICATION_UNAVAILABLE`. Turning it on needs
both `APP_IDENTITY_VERIFICATION_ENABLED=true` **and** an integrated provider, which requires the legal review listed
under "Blockers and production gates" in `docs/IMPLEMENTATION_STATUS.md` (GDPR / North Macedonia applicability, legal
basis, DPIA, vendor DPA, transfer and retention review). No identity documents are stored.

## Tests

- `SteamLinkControllerTest`: start URL, return-URL and nonce checks, `check_authentication` against a local fake Steam
  (real HTTP, HMAC-signed assertions), tampered, replayed, expired and cancelled responses, Steam errors and timeouts,
  one Steam account per user, allowed app addresses.
- `FaceitStatsServiceTest`, `HttpFaceitClientTest`, `FaceitEndpointTest`, `FaceitClientSelectionTest`,
  `EsportsUnavailableByDefaultTest`: explicit unavailable states (no key, API failure, timeout, no data), stale data
  with its time, nothing invented.
- `IdentityVerificationProductionProfileTest`, `IdentityVerificationSwitchTest`: off by default in the `prod`
  profile and still off when only the switch is on.
- `apps/mobile/src/esports/__tests__/EsportsPanel.test.tsx`: the app's Steam and FACEIT states.
