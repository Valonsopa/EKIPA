tasks/T08.md
T08 — Launch readiness: security, deployment, app builds and pilot tests
RECOMMENDED_AI: claude claude-opus-5-5, xhigh reasoning

# T08 - Launch readiness: security, deployment, app builds and pilot tests

Status: Not started | Completion: 0% (0/5 gates)

Recommended AI: claude claude-opus-5-5, xhigh reasoning

- [ ] AUTO: Security tests prove rate limits on sign-in and OTP, secure headers and CORS rules, that secrets come only from the environment, and that production refuses to start with default or missing secrets; `npm test` passes
- [ ] AUTO: A Dockerfile for `services/api` and a production compose/deploy file exist, and a test builds the image and runs the server against PostgreSQL until `/actuator/health` is UP (in a Testcontainers or CI job that `npm test` runs when Docker is available); `npm test` passes
- [ ] AUTO: Pilot acceptance tests run the main pilot flows end to end against the server (register, verify, profile, find a player, create and join a match, check in, report, delete account); `npm test` passes
- [ ] AUTO: `apps/mobile/eas.json` defines signed Android and iOS production profiles that read credentials from EAS secrets, and `npm run export:android --workspace @ekipa/mobile` still succeeds; `npm test` passes
- [ ] HUMAN: Follow the deployment runbook with your own hosting and store accounts, install the Android or iPhone build, and confirm that it connects to the live server and the pilot flows work

## Objective
Get EKIPA ready for a real pilot. Do a security review and fix what it finds. Package the server for deployment on any Docker host with managed PostgreSQL. Prepare signed Android and iPhone builds, and write the runbooks the person needs to go live once their accounts and keys are in place.

## Notes for the builder
- Write the security review results to `docs/security-review.md`: what was checked, what was fixed, and what is left open.
- Deployment: a multi-stage Dockerfile for the API, `infra/` production compose and environment template (`.env.example`, no real values). Flyway runs on startup. Keep it free of any single hosting provider.
- Mobile: EAS Build config, app identifiers, versioning and the API URL per environment. Do not commit signing keys.
- Runbooks in `docs/runbooks/`: deploy, roll back, back up and restore the database, rotate secrets, and submit to the app stores.
- Do not fake outside services. Anything that needs the person's accounts goes in a "You need to provide" checklist in the runbook.
- Update the remaining acceptance criteria in `docs/IMPLEMENTATION_STATUS.md`, and write a final summary of what is done and what is waiting on the person.
