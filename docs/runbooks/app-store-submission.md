# Build, sign and submit the phone app (T08)

The phone app (`apps/mobile`) is built and signed by **EAS Build** (Expo Application Services) and submitted with
**EAS Submit**. Signing keys never touch the repository. Every build profile in `apps/mobile/eas.json` uses
`credentialsSource: "remote"`, so EAS keeps the Android upload keystore, the iOS distribution certificate and the
provisioning profile. `.gitignore` refuses `credentials.json`, `*.jks`, `*.keystore`, `*.p8`, `*.p12` and
`*.mobileprovision`. `easBuildConfig.test.ts` checks all of this on every `npm test`.

## You need to provide

- [ ] An Expo account, and an EAS project for the app. Run `npx eas-cli init` in `apps/mobile` once, which prints a
      project id.
- [ ] A Google Play Console developer account (one-time fee) with an app created for the package `app.ekipa.mobile`,
      and a Google Cloud service account JSON key with release rights, uploaded to EAS (see below). It is never
      committed.
- [ ] An Apple Developer Program membership (yearly fee), an App Store Connect app for the bundle id
      `app.ekipa.mobile`, and an App Store Connect API key, uploaded to EAS.
- [ ] The live API address from [deploy.md](deploy.md), for example `https://api.example.org`.
- [ ] Store listing texts in Albanian, Macedonian and English, screenshots, an icon (a placeholder mark is in `apps/mobile/assets/brand/`; replace it with the designed logo before the store build), a privacy policy URL and the
      data-safety / privacy-nutrition answers (the app stores account, profile and match data and uses the camera
      only to scan check-in QR codes).

The identifiers `app.ekipa.mobile` (Android package and iOS bundle id) are PROPOSED in `apps/mobile/app.json`. Change
them before the first upload if you want different ones; after that the stores do not allow a change.

## Build settings per environment

`apps/mobile/app.config.ts` reads these at build time. Set them as **EAS environment variables**, never in a file:

| Variable | Where | Meaning |
| --- | --- | --- |
| `EXPO_PUBLIC_API_URL` | EAS environments `preview` and `production` | The API address the app talks to. Release builds stop with an error unless it is a public `https://` address, so a store build can never point at `localhost`. Local development falls back to `http://localhost:8080`. |
| `EAS_PROJECT_ID` | your shell (required for every `eas` command) and the EAS environments | Your EAS project id. It is not secret, but it belongs to your account, so it is not committed. `app.config.ts` reads it from here only, so `eas` cannot find the project without it. |

First, right after `npx eas-cli init` prints the project id, make it available to every later `eas` command in
your shell. Add the line to your shell profile so that new terminals have it too:

```bash
export EAS_PROJECT_ID=<project id>          # PowerShell: $env:EAS_PROJECT_ID = "<project id>"
```

Then store the build settings on EAS:

```bash
cd apps/mobile
npx eas-cli env:create --environment production --name EXPO_PUBLIC_API_URL --value https://api.example.org --visibility plaintext
npx eas-cli env:create --environment preview    --name EXPO_PUBLIC_API_URL --value https://api.example.org --visibility plaintext
npx eas-cli env:create --environment production --name EAS_PROJECT_ID --value <project id> --visibility plaintext
npx eas-cli env:create --environment preview    --name EAS_PROJECT_ID --value <project id> --visibility plaintext
```

## Versions

- `expo.version` in `app.json` is the version people see (for example `0.1.0`). Raise it for each store release.
- Build numbers (Android `versionCode`, iOS `buildNumber`) are kept by EAS (`appVersionSource: "remote"`), and the
  `production` profile raises them on every build (`autoIncrement`).

## Signing credentials (once)

```bash
cd apps/mobile
npx eas-cli credentials            # Android: let EAS generate the upload keystore; iOS: sign in to Apple, let EAS create the certificate and profile
```

For Android, turn on **Play App Signing** when you create the app in Play Console. Google then keeps the real release
key, and a lost upload key can be replaced. Upload the Play service-account key and the App Store Connect API key in
the same `eas credentials` menu, or on expo.dev under the project's credentials. Do not save them in the repository.

## Test build for the pilot (internal)

```bash
npx eas-cli build --profile preview --platform android   # an installable .apk, signed by EAS
npx eas-cli build --profile preview --platform ios       # an ad-hoc build: register the testers' iPhones first (eas device:create)
```

Install the build, sign in against the live API, and follow the pilot flows: register, verify, profile, find a
player, create and join a match, check in, report, delete account.

## Store builds and submission

```bash
npx eas-cli build  --profile production --platform all    # Android App Bundle + iOS archive, both signed by EAS
npx eas-cli submit --profile production --platform android --latest   # to the Play "internal" testing track as a draft
npx eas-cli submit --profile production --platform ios --latest       # to App Store Connect / TestFlight
```

Then, in Play Console, promote the internal release once the testers are happy. In App Store Connect, add the build to
TestFlight testers, and send it for review when ready. The app declares `usesNonExemptEncryption: false` (it only uses
HTTPS), so no export-compliance documents are needed.

## What `npm test` checks without your accounts

- `npm run export:android --workspace @ekipa/mobile` bundles the app for Android, the same JavaScript step EAS Build
  runs before it signs.
- `easBuildConfig.test.ts` checks that the production and preview profiles of `eas.json` are signed through EAS,
  build store-ready formats, contain no keys, passwords or key paths, and refuse a missing or non-HTTPS API address.

A real signed build needs your Expo and store accounts, so it is part of the HUMAN gate.
