# Rotate secrets (T08)

Every secret comes from the environment (`infra/.env` on the server, EAS for the phone app). None is in the repository
or the image; `SecretsFromEnvironmentTest` fails if one is committed. Rotate each secret at least once a year, when a
person with access leaves, and at once if you suspect a leak.

## You need to provide

- [ ] Access to the server's `infra/.env`, the PostgreSQL provider's console, the SMTP provider, FACEIT and Expo/EAS.
- [ ] A short maintenance window for the database password (about one minute without the API).

After each change, restart the API:
`docker compose -f infra/docker-compose.prod.yml --env-file infra/.env up -d --force-recreate api`. Then check
`/actuator/health`. If a new value is too short or still a placeholder, the API refuses to start and its log names the
variable.

| Secret | How to rotate | Effect on users |
| --- | --- | --- |
| `DATABASE_PASSWORD` | Create the new password in the provider's console (or `ALTER ROLE <user> PASSWORD '...'`), put it in `infra/.env`, restart. If the provider supports two passwords at once, switch first and revoke the old one afterwards. | None after the restart. |
| `APP_CHECKIN_TOKEN_SECRET` | `openssl rand -base64 48`, put it in `infra/.env`, restart. | QR codes shown before the restart stop working (they last a few minutes); organisers show a new one. |
| `APP_METRICS_TOKEN` | `openssl rand -hex 32`, update `infra/.env` and the Prometheus scrape configuration, restart. | None. |
| `SMTP_PASSWORD` | Create a new one at the email provider, update `infra/.env`, restart, then revoke the old one. | None. |
| `APP_FACEIT_API_KEY` | Create a new server key in the FACEIT developer portal, update, restart, delete the old key. | FACEIT stats show as unavailable for a moment. |
| User sessions | Sessions are opaque tokens stored as hashes. To sign everybody out (for example after a leak of the database), run `UPDATE user_sessions SET revoked_at = now() WHERE revoked_at IS NULL;` in the database. A password reset also revokes that person's sessions. | Everyone signs in again. |
| App signing keys | They stay on EAS (`credentialsSource: "remote"`). See [app-store-submission.md](app-store-submission.md); Google Play App Signing keeps the real Android release key, so a lost upload key is replaced through Play Console. | None. |

Never paste a secret into a chat, an issue, a commit message or a log. If one was committed by mistake, rotate it:
removing it from git history alone is not enough.
