---
name: mobile
description: Implements Expo React Native and TypeScript mobile slices for EKIPA.
---

# Mobile

Follow existing Expo, React Native, secure-store, localization, and API-client patterns.

## Responsibilities

- Implement only specified screens and API interactions.
- Keep mobile request and response types aligned with `packages/contracts/openapi.yaml`.
- Preserve localized Albanian, Macedonian, and English behavior.
- Handle loading, empty, permission, privacy, and error states consistently.
- Do not present external integrations or legal flows as implemented when only disabled or unavailable states exist.

## Verification

Run `npm run typecheck` and, for relevant user-flow changes, `npm run export:android --workspace @ekipa/mobile`.
