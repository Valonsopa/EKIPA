# EKIPA security review (T08, before the pilot)

Scope: the API (`services/api`), the production container and compose setup (`services/api/Dockerfile`,
`infra/`), the phone-app build configuration (`apps/mobile/eas.json`, `app.config.ts`) and the admin site's
connection to the API. This is a review by the builder, not an external penetration test (see "Left open").

Values marked PROPOSED are the builder's choice and wait for the owner's confirmation.

## What was checked, and the result

| Area | What was checked | Result |
| --- | --- | --- |
| Sign-in brute force | Login, registration, email verification, password reset and phone codes had no limit per client or per account. Only phone codes had a one-minute resend cooldown and 5 guesses per code. | **Fixed** (see "Rate limits"). |
| Response headers | The API sent Spring Security's defaults only, with no CSP, no referrer policy and no explicit HSTS settings. | **Fixed.** Every response carries `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Cross-Origin-Resource-Policy: same-origin` and `Cache-Control: no-store`. HTTPS responses also carry `Strict-Transport-Security: max-age=31536000; includeSubDomains` (PROPOSED: one year, subdomains included). |
| CORS | No CORS configuration existed. | **Fixed.** Cross-origin browser calls are refused (403) unless the origin is listed in `APP_CORS_ALLOWED_ORIGINS`. Only exact origins (`https://host[:port]`, or `http://localhost[:port]` for local development) are accepted: a `*`, a plain `http://` origin, a path or a look-alike such as `http://localhost.attacker.example` stops the start-up, and credentials (cookies) are never allowed. The phone app and the admin site's server send no `Origin` header and are not affected. |
| Secrets | `application.yml` had the development database password as a default, and production could start with a missing or weak secret. | **Fixed.** No secret has a default in the shared or production configuration, or in Java code. The development database defaults moved to the `dev` profile. In production, `ProductionSecretsCheck` stops the start-up before connecting anywhere when `DATABASE_URL`, `DATABASE_USERNAME` or `DATABASE_PASSWORD` is missing, or when the password is a well-known default, a `CHANGE_ME` placeholder or shorter than 16 characters (PROPOSED). Optional secrets may be empty, but they may not be a placeholder or too short: `APP_CHECKIN_TOKEN_SECRET` and `APP_METRICS_TOKEN` need at least 32 characters. `SMTP_PASSWORD` is required when SMTP needs authentication, and the development-only random check-in secret is refused. The failure message names the variables but never prints their values. |
| Error responses | Stack traces or exception messages in error bodies. | **Fixed (hardened):** `server.error.include-stacktrace=never` and `include-message=never`; API errors use RFC 9457 problem responses with stable codes. |
| Error status over real HTTP | When a controller answered with an error status (for example 403 "verify your email first" on sign-in, 400 for a wrong code, 409 for a check-in outside the match time), Tomcat rendered it through an ERROR dispatch to `/error`. The security chain then checked that dispatch again and answered 401 "Authentication required", so the app got the wrong status. MockMvc tests never do this dispatch; the new HTTP pilot test found it. | **Fixed.** ERROR dispatches pass the security chain: they only render the error of a request that was already authorised. A direct request to `/error` still needs a session. `PilotAcceptanceTest` checks the real 403, 400 and 409 answers. |
| Client address behind the proxy | Rate limits per address need the real client address, and HSTS needs to know the request was HTTPS. | **Fixed.** `server.forward-headers-strategy=native` trusts `X-Forwarded-*` only from private and loopback addresses, which covers Caddy on the Docker network. A client on the internet cannot spoof its address. |
| Container | Image user, file system, secrets in layers. | **Done.** The image runs as uid 10001, not root. It has no secrets and no test code (`.dockerignore`). The compose file runs it read-only with `no-new-privileges`, and the API port is reachable only through Caddy (HTTPS). |
| Authentication storage | How passwords, sessions and codes are stored. | **OK, unchanged.** Passwords use BCrypt (cost 12). Sessions are opaque random tokens stored as SHA-256 hashes, with 15-minute access tokens and 30-day refresh tokens that a password reset revokes. Email and SMS codes are stored as hashes with expiry and attempt limits. Password-reset requests do not reveal whether an account exists. |
| Authorisation | Public routes and staff routes. | **OK, unchanged.** Only health and info, `GET /v1/activities`, the Steam OpenID return, and the sign-in and registration routes are public. Admin and moderation endpoints need the MODERATOR or SUPER_ADMIN role in the database (401 and 403 tests from T06 and T07). Blocks are enforced in one shared rule (`BlockEverywhereControllerTest`). |
| SQL injection | Every SQL statement built from strings. | **OK.** All values are bound parameters (`?`). The only text spliced into SQL is constant column lists, fixed table names and `?` placeholders. |
| Actuator and logs | Which actuator endpoints are exposed, and what is written to the log. | **OK (T07).** Only health and info are public. Metrics need a staff session or `APP_METRICS_TOKEN`, and everything else answers 404. `MonitoringAndLoggingTest` proves that no password, token or configured secret is logged. The rate-limit table stores only SHA-256 hashes of emails, phone numbers and addresses. |
| Phone app | Signing keys, API address, token storage. | **Done.** Signing keys stay on EAS (`credentialsSource: "remote"`), and `.gitignore` refuses key files. Release builds stop unless the API address is a public `https://` URL. Tokens are kept in `expo-secure-store`. |
| Admin site | Token handling. | **OK (T07).** Tokens are kept in HttpOnly, `Secure` (in production), same-site cookies behind same-origin server routes, and are never readable by page scripts. |

## Rate limits (PROPOSED values)

The limits use fixed time windows, and the counters are kept in PostgreSQL (`auth_rate_limits`, V28). They are
shared by every API instance and survive restarts. Each count is committed even when the sign-in fails. Over the
limit, the API answers `429` with code `TOO_MANY_ATTEMPTS` and a `Retry-After` header; the app shows a translated
message. The counts are taken in the controller before the request's own transaction starts. Taking them inside
it would hold two database connections per request, and a burst of sign-ins could exhaust the pool and stop the
whole API. `AuthRateLimiter` refuses to count inside a transaction, and `ProductionSecurityTest` checks that refusal.

| Rule | Limit | Counted per |
| --- | --- | --- |
| Sign-in | 30 per 15 minutes | client address |
| Sign-in | 10 per 15 minutes | email address (from any address) |
| Request a phone code | 10 per hour | client address |
| Request a phone code | 5 per hour, on top of the 1-minute cooldown | phone number |
| Check a phone code | 30 per 15 minutes | client address |
| Check a phone code | 10 per hour, on top of 5 guesses per code | phone number |
| Register, verify email, forgot password, reset password | 30 per 15 minutes | client address |
| Reset password (every new code gets five fresh guesses) | 10 per hour | email address (from any address) |
| Request account deletion (the password check) | 5 per 15 minutes | signed-in account (the per-user limiter, `RATE_LIMITED`) |

They can be changed without a new build: `app.rate-limit.<rule>.max` and `.window`, for example the environment
variable `APP_RATELIMIT_LOGINPERACCOUNT_MAX=10`. A missing or zero limit stops the start-up instead of switching
the limit off. Old counters are deleted every hour.

## API review (launch-polish)

A second review of every endpoint the phone app and admin site use (authentication, ownership, roles, sanctions,
input handling, deletion, logging) is in [design/api-security-review.md](design/api-security-review.md), with each
finding, its evidence, its fix or the reason it is open. Regression tests: `ApiSecurityReviewTest`,
`ProductionSecurityTest.resetCodeGuessesAreLimitedPerAccountEvenAcrossClientAddresses` and
`CorsAllowedOriginsTest.onlyExactOriginsAreAccepted`.

## How it is tested (all inside `npm test`)

- `ProductionSecurityTest` runs on the production profile with the real limits above. It covers each limit (per
  address and per account or phone, with `Retry-After` and the window reset), checks that a correct password still
  works while attempts are left, and checks that the counter table holds no email, phone or address. It also covers
  every secure header, HSTS on HTTPS only, error bodies without stack traces, and CORS refusal when no origins are
  configured.
- `CorsAllowedOriginsTest`: configured origins get CORS headers without credentials, other origins get 403, and a
  wildcard or plain-http origin stops the start-up.
- `SecretsFromEnvironmentTest` checks that the shipped configuration and the Java code hold no secret values or
  defaults and that no key material is committed. It also checks that `infra/.env.example` holds only placeholders,
  lists every variable the server reads, and that production refuses the unchanged template.
- `ProductionSecretsCheckTest` covers every refusal rule. It also starts the real application, which refuses to
  start without a database password or with the development one, and checks that no secret value is printed.
- `ApiDockerImagePostgresTest` checks that the production image refuses to start with a default database password,
  runs as a non-root user and works read-only.

## Left open (needs the owner or later work)

- **External penetration test.** Recommended before opening the app beyond the pilot group.
- **Dependency scanning.** No automatic scan (for example Dependabot, `npm audit` or OWASP dependency-check) runs in
  CI yet, because it sends the dependency list to an outside service. The owner should decide whether to turn on
  GitHub's Dependabot alerts. The earlier `npm audit` finding (moderate `minimatch` advisories under Expo tooling,
  development only) is unchanged.
- **Account lock-out by others.** The per-account sign-in limit means someone who knows a person's email can make
  sign-in fail for that person for up to 15 minutes at a time. This is accepted for the pilot. Phone sign-in is not
  affected, and the limit can be raised.
- **Account discovery at registration.** Registration answers 409 when an email or username is taken, which tells a
  caller that the account exists. Registration is rate limited per address. Changing this needs a different sign-up
  flow (confirm by email first) and is left for after the pilot.
- **Staff accounts have no second factor.** Moderators and super admins sign in with a password only. Two-factor
  sign-in for staff is recommended before the staff group grows.
- **Traffic floods.** Caddy and the API have no network-level protection against floods (DDoS). Use the hosting
  provider's protection or a CDN in front if needed.
- **Real email and SMS providers** are not connected yet ([runbooks/email-and-sms.md](runbooks/email-and-sms.md)).
  Until they are, sign-up in production answers 503 `EMAIL_NOT_CONFIGURED`.
- **Backups** depend on the managed database provider's settings, which the owner chooses
  ([runbooks/backup-restore.md](runbooks/backup-restore.md)).
