# Mobile Google and Apple sign-in setup

## Current status

Google and Apple sign-in are **not implemented or verified**. The mobile app currently supports email/password registration, email verification, login, and password reset. It has no provider SDK, callback flow, federated-auth API endpoint, or account-linking policy. Do not add social-login buttons until those pieces work end to end.

## Required implementation and configuration

1. **Approve the backend contract first.** Add a reviewed OpenAPI operation for exchanging a Google or Apple identity token. The API must validate the provider signature against its published keys, issuer, audience, expiry, nonce, and required verified-email claims, then issue the existing opaque EKIPA session tokens. Never trust a client-supplied user ID or email as proof of identity.
2. **Define account linking.** Do not silently link accounts solely because provider and password-account emails match. Require verified provider identity and an explicit authenticated linking flow, with database uniqueness and a safe conflict response.
3. **Register Google clients.** In Google Cloud Console, configure the consent screen and OAuth clients for the final Android application ID and iOS bundle ID. Add the Android signing certificate fingerprints for development and release. Keep client IDs in app configuration; keep any confidential server credentials only in the server's secret store.
4. **Register Apple Sign In.** Use an eligible Apple Developer account to enable the Sign In with Apple capability for the iOS app identifier. If a web/service-ID redirect is required, register the service ID, return domain, and exact HTTPS callback URL. Configure the Expo native entitlement/plugin and test on a signed iOS build.
5. **Configure app IDs and redirects per environment.** Choose stable development, staging, and production application identifiers and `ekipa://` redirect routes. Register exact redirect URIs with each provider; verify the generated URI on device. Do not rely on an Expo proxy redirect in production.
6. **Add supported SDKs and native configuration.** Select Expo-compatible Google and Apple authentication packages for the repository's Expo SDK version. Add platform plugins, bundle/package IDs, and callback handling, then rebuild native binaries. Handle cancellation, provider errors, account conflicts, and loading state without creating a session.
7. **Protect secrets.** Public OAuth client IDs may be embedded in the app. Never store client secrets, signing keys, Apple private keys, or service credentials in `EXPO_PUBLIC_*` variables or the repository. Store server credentials in the deployment secret manager.
8. **Verify the complete flow.** Test new provider account creation, existing-account linking, denied/cancelled consent, invalid/expired/replayed tokens, unverified email, network/provider outage, logout, refresh, and secure session persistence on real Android and iOS builds before enabling the buttons.

## Current blockers

- No Google OAuth client IDs, Apple Developer capability, service ID, or registered redirects were provided.
- No compatible provider SDKs or app plugin configuration are present in `apps/mobile`.
- The OpenAPI contract and Spring API have no federated identity-token exchange or explicit account-linking endpoint.
- Therefore, live Google and Apple authentication must remain disabled and unverified until all steps and tests above are complete.
