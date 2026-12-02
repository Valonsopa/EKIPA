# EKIPA — Proposal to finish the project up to launch

## 1. What the project is today

EKIPA is an app for sports and esports players in North Macedonia, in Albanian, Macedonian and English. People can find other players, make friends, organise casual matches and join teams. The full product description is in the Word file `docs/EKIPA_Specifikimi_i_Plote_i_Produktit_dhe_Implementimit.docx`. The project keeps a detailed progress checklist against it in `docs/IMPLEMENTATION_STATUS.md`. Note: I was told not to run any commands this time, so I could not open the Word file itself. Everything below comes from the code and from that checklist.

**How it is organised** (one shared folder holding several parts):
- `services/api` is the **server**, also called the "API": the program that stores data and enforces the rules. It is written in Java with Spring Boot and keeps data in a PostgreSQL database. The database layout is built in numbered steps called "migrations", 18 so far.
- `apps/mobile` is the **phone app**, built with Expo / React Native, which runs on both Android and iPhone. Its screens are sign-in, explore, search, matches, casual squads, official teams and profile, with a colour theme for each sport.
- `apps/admin` is a small **admin website** (Next.js). Super-admins use it to grant and remove "team creator licenses".
- `packages/contracts/openapi.yaml` is the written **contract**: the exact list of requests the phone app can send to the server.
- `packages/i18n` holds the translated text in the three languages.
- `docs/` holds the specification, feature specs, decision records and how-to guides ("runbooks").
- `.github/agents/` holds 8 AI-helper role descriptions: spec architect, backend, contract, mobile, test, security/privacy, reviewer and release.
- The `relay-*.py` / `relay-*.sh` files in the main folder are helper scripts for running AI agents. They are not part of the product.

**What already works** (according to the checklist, and the matching code and tests exist):
- Register and log in with email and password. Sign-ins are secure and can be revoked. Email verification works only with a fake test code, because no real email service is connected yet.
- Profile editing, choosing several sports/activities, and a separate rank for each activity.
- Friends: send, accept and decline requests, unfriend, and block/unblock.
- "Looking to Play" posts with visibility, expiry, suggested partners and invitations.
- One search for activities, players, posts, casual matches and official teams. It has filters and per-user rate limits.
- Casual matches: create, join, waitlist, invitations, blocking of overlapping times, informational results, and attendance check-in by the organiser.
- Casual squads, plus official teams with eligibility rules (Gold I rank or a license), captains, invitations and roster management.
- The admin console for creator licenses.
- 13 of the 25 acceptance criteria in the checklist are ticked.

**What is not done**: real email/SMS, rankings that change from verified results, disputes, tournaments and brackets, referees, reports and moderation, Steam/FACEIT esports linking, identity checks, venue search, account deletion, full localisation, the rest of the admin panel, monitoring, production deployment, and app-store builds.

## 2. What I understood you want

You want EKIPA finished according to the specification document, so it can be shipped to real users. The work should continue from what is already built rather than start over. You want me to organise the work as a team of specialised AI agents (backend, mobile, tests, security, release and so on) and to drive it myself. The existing checklist and acceptance criteria should be the measure of "done". Things that need outside accounts or legal approval should be prepared safely but not faked.

## 3. Questions I would ask

1. **Do you have accounts and keys for outside services?** These are: an email provider, SMS, Steam, FACEIT, push notifications, app stores and hosting.
   *Assumption:* Not yet. I will build each connection behind a clear "not available" state so you only need to plug the keys in later.
2. **Which launch should we aim for first: a small pilot (one city, a few sports) or the full product, including tournaments and esports?**
   *Assumption:* A pilot launch first: everything in stages A–C, plus moderation, admin, account deletion and deployment. Tournaments and esports linking come right after.
3. **Where should the server run (which hosting company or server)?**
   *Assumption:* A standard Docker-based setup with a managed PostgreSQL database. I will write it so it can move between providers.
4. **Is identity verification (ID or face checks) required for launch?**
   *Assumption:* No. It stays switched off in production until the legal review described in the checklist is done.
5. **Do you want a review at each milestone or only at the end?**
   *Assumption:* A short summary after each milestone, with work continuing unless you object.

## 4. How it is built and tested

**Tech stack already in use (I will keep it):** Java 21 + Spring Boot 3 + PostgreSQL + Flyway (for database migrations) on the server. Expo React Native + React 19 + TypeScript in the phone app. Next.js in the admin site. Node.js 24 with npm workspaces ties the JavaScript parts together. Docker Compose runs the local database. GitHub Actions is the "CI": automatic checks on every change. Python appears only in the agent relay scripts, not in the product.

**Exact commands that run the automatic checks today** (the same ones CI runs):
- Server tests (around 54+ integration tests, using a temporary in-memory database): `mvn -B -f services/api/pom.xml verify`
- Phone app and admin type checks (catch coding mistakes without running the app): `npm install` then `npm run typecheck`
- Phone app build check: `npm run export:android --workspace @ekipa/mobile`
- Admin site: `npm run build --workspace @ekipa/admin`, then `npm run smoke-check --workspace @ekipa/admin` while the site is running.

**Gap:** the phone app and admin site have no real automatic tests, only type checks and build checks. I propose adding a `test` script that uses Jest (the standard test tool for Expo) for the phone app, and making `npm test` at the root run it.

## 5. Milestones

1. **Cleaner foundation:** fix the duplicated paragraph in the status file, add phone-app tests and make `npm test` work, and get CI fully green.
2. **Finish Stage A:** real email delivery behind a switch, phone OTP (one-time SMS codes) prepared, and all screens, errors and notifications translated into the three languages (AC-24). You can switch the app language and see everything change.
3. **Finish discovery and social features:** venue search, team availability, and blocks that cover every feature (AC-09, AC-11). You can search and find venues and teams in the app.
4. **Finish matches and teams:** team-vs-team matches, QR or referee check-in, no-show reports (AC-18), and proof that it all works on a real PostgreSQL database (AC-02, AC-07). You can run a full team match from creation to check-in.
5. **Competition:** ranked results that change ratings exactly once, disputes, seasons, tournaments with group and knockout brackets, and assigned referees (AC-14 to AC-17). You can create a tournament and watch the bracket and standings update.
6. **Esports and identity:** Steam login through the official method, FACEIT stats shown as "unavailable" when no data comes back, and identity checks kept switched off (AC-21 to AC-23). You can link a Steam account in the app.
7. **Safety and privacy:** reports with review and appeal, the moderation queue in the admin site, and an account-deletion workflow (AC-19, AC-25). You can report a user and handle it as an admin.
8. **Complete admin panel and monitoring:** user, content and match management, plus logs and health dashboards. You can manage the platform from the admin site.
9. **Launch readiness:** security review, deployment setup, signed Android and iPhone builds, runbooks, and pilot acceptance tests. You get an installable app connected to a live server.

## 6. Risks

1. **Outside dependencies:** email, SMS, Steam, FACEIT, app stores and hosting all need accounts or approvals that only you can provide. Without them the app can be "finished" but not truly live.
2. **Untested on the real database:** the server tests use a stand-in database (H2), not PostgreSQL. Problems that only show up when many people act at the same moment have not been checked yet.
3. **Phone app and admin site have no real tests:** they are only type-checked and built, so a broken screen would not be caught automatically.
4. **Large scope still open:** tournaments, rankings, moderation and esports are the hardest parts, and none of them is started. Some details in the Word specification may also be read differently than intended, because I could not open it directly this time.
