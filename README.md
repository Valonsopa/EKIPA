# EKIPA

EKIPA is a multilingual sports and esports platform for North Macedonia. The product requirements are preserved in [`docs/EKIPA_Specifikimi_i_Plote_i_Produktit_dhe_Implementimit.docx`](docs/EKIPA_Specifikimi_i_Plote_i_Produktit_dhe_Implementimit.docx). The staged delivery checklist is [`docs/IMPLEMENTATION_STATUS.md`](docs/IMPLEMENTATION_STATUS.md).

## Current checkpoint

The first Stage A vertical is the activity catalog: a Spring Boot REST API backed by PostgreSQL/Flyway and an Expo mobile screen that loads and localizes the catalog in Albanian, Macedonian, or English. It includes Futboll and Counter-Strike 2 pilot flags; the other catalog activities are also available. Authentication, user profiles, and the later product stages are not implemented yet.

## Run locally

Requirements: Java 21, Maven 3.9+, Node.js 20+, npm, and Docker Compose.

1. Start PostgreSQL: `docker compose -f infra/docker-compose.yml up -d`.
2. Start the API: `mvn -f services/api/pom.xml spring-boot:run`.
3. Check `http://localhost:8080/v1/activities?locale=sq`.
4. Install mobile dependencies from the repository root with `npm install`.
5. Start Expo with `npm run start --workspace @ekipa/mobile`. Set `EXPO_PUBLIC_API_URL` to an API URL reachable from the device (for an emulator, `localhost` may need to be replaced with the host's LAN address).

The API uses Flyway to create and seed the catalog schema. Its tests use an isolated H2 database and do not require Docker.

## Repository layout

- `apps/mobile` — Expo React Native application
- `services/api` — Spring Boot modular-monolith API
- `packages/contracts` — OpenAPI contract
- `packages/i18n` — shared Albanian, Macedonian, and English copy
- `infra` — local development infrastructure
- `docs` — source specification, status, and architecture decisions
