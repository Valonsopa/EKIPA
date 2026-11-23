# EKIPA

EKIPA is a multilingual sports and esports platform for North Macedonia. The product requirements are preserved in [`docs/EKIPA_Specifikimi_i_Plote_i_Produktit_dhe_Implementimit.docx`](docs/EKIPA_Specifikimi_i_Plote_i_Produktit_dhe_Implementimit.docx). The staged delivery checklist is [`docs/IMPLEMENTATION_STATUS.md`](docs/IMPLEMENTATION_STATUS.md).

## Current checkpoint

The foundation includes the localized activity catalog and a basic email/password account flow: mock email verification and password reset in development, hashed passwords, opaque rotating sessions, private profile editing, multi-activity selection, and session revocation. Signed-in users can use unified search for localized activities, verified player profiles, and active individual Looking to Play posts, with type/activity/city/mode filters, public/friend visibility, and block checks. City filtering uses profile city only; it does not collect precise location, and availability search only reveals city from public profiles. The mobile app presents the typed results and lets users send friend requests from player results. For an active availability post, users can request recommendations that pair `PLAYER_LFG` with `INDIVIDUAL_LTP` for the same activity, respecting visibility, expiry, and blocks and ranking same-city public profiles first. Recommendations do not reserve places; a suggested friend can be invited through the existing explicit-consent workflow. Friend requests can be managed through the API and mobile profile; users can also block/unblock users. Search and social actions have database-backed per-user rate limits. Individual Looking to Play posts support player LFG/availability modes, public/friends/private visibility, and expiry in the API and mobile profile. Owners can invite verified friends to an availability post; recipients explicitly accept or decline, and acceptance does not create match membership. Real email delivery is not configured; the production profile returns an explicit unavailable response until an email provider is integrated. Phone OTP, team availability, match/team/tournament invitations, time/platform/skill compatibility, and discovery for matches, teams, and venues remain unimplemented.

## Run locally

Requirements: Java 21, Maven 3.9+, Node.js 24+, npm, and Docker Compose.

1. Start PostgreSQL: `docker compose -f infra/docker-compose.yml up -d`.
2. Start the API in local development mode: `mvn -Dspring-boot.run.profiles=dev -f services/api/pom.xml spring-boot:run`.
3. Check `http://localhost:8080/v1/activities?locale=sq`.
4. Install mobile dependencies from the repository root with `npm install`.
5. Start Expo with `npm run start --workspace @ekipa/mobile`. Set `EXPO_PUBLIC_API_URL` to an API URL reachable from the device (for an emulator, `localhost` may need to be replaced with the host's LAN address).

The API uses Flyway to create and seed the catalog schema. Its tests use an isolated H2 database and do not require Docker.

The local `dev` profile exposes a mock verification code in the registration response so the flow can be exercised without email credentials. Do not enable that profile in a deployed environment. The default `prod` profile requires explicit database connection settings and disables registration until a real email provider is configured. Tokens are stored in the mobile OS secure store; the API stores only token hashes.

## Repository layout

- `apps/mobile` — Expo React Native application
- `services/api` — Spring Boot modular-monolith API
- `packages/contracts` — OpenAPI contract
- `packages/i18n` — shared Albanian, Macedonian, and English copy
- `infra` — local development infrastructure
- `docs` — source specification, status, and architecture decisions
- `docs/specs` — feature specifications and reusable spec, architecture, and task templates

## Spec-driven development

Feature work starts with `docs/spec-driven-development.md`. New specifications belong in `docs/specs/` and must link their implementation evidence; use `docs/IMPLEMENTATION_STATUS.md` only for verified behavior.
