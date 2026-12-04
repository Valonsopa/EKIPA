# Deploy the EKIPA API (T08)

The API ships as one Docker image (`services/api/Dockerfile`). It runs on any Linux host with Docker, behind the
Caddy reverse proxy in `infra/docker-compose.prod.yml`, which gets and renews the HTTPS certificate. The database is
**managed PostgreSQL 16** from a provider of your choice. Nothing in this setup is tied to one hosting company.

Flyway migrates the database every time the API starts. The API refuses to start when a required secret is missing
or still a default (`ProductionSecretsCheck`), and it names the variable to fix without printing its value.

Related runbooks: [rollback.md](rollback.md), [backup-restore.md](backup-restore.md),
[rotate-secrets.md](rotate-secrets.md), [monitoring-and-logs.md](monitoring-and-logs.md),
[app-store-submission.md](app-store-submission.md), [email-and-sms.md](email-and-sms.md).

## You need to provide

- [ ] A Linux server (2 vCPU and 2 GB RAM are enough for the pilot) with Docker Engine 24+ and the Compose plugin,
      and ports 80 and 443 open to the internet.
- [ ] A domain name for the API, for example `api.example.org`, with an `A`/`AAAA` record pointing at the server.
- [ ] A managed PostgreSQL 16 database: host, database name, user and password. Turn on the provider's daily
      backups and point-in-time recovery (see [backup-restore.md](backup-restore.md)). Allow connections only from
      the server's address, and require TLS (`?sslmode=require` in `DATABASE_URL`).
- [ ] Generated secrets: `APP_CHECKIN_TOKEN_SECRET` (and `APP_METRICS_TOKEN` if you scrape metrics). Use
      `openssl rand -base64 48`.
- [ ] An SMTP account for verification and password-reset emails (until then, sign-up answers 503
      `EMAIL_NOT_CONFIGURED`; see [email-and-sms.md](email-and-sms.md)).
- [ ] Optional: a FACEIT server API key (`APP_FACEIT_API_KEY`).
- [ ] A place to keep `infra/.env` safe (a password manager or your host's secret store). It is never committed.

## Environment variables

`infra/.env.example` lists every variable with a comment. Copy it to `infra/.env` on the server and replace every
`CHANGE_ME`. `SecretsFromEnvironmentTest` checks that the template lists every variable the server reads.

| Variable | Required | Meaning |
| --- | --- | --- |
| `API_DOMAIN` | yes | Public name of the API. Caddy requests the certificate for it. |
| `EKIPA_API_IMAGE` | no | Image tag to run, default `ekipa-api:latest`. Set an exact tag (for example `ekipa-api:2026-12-04-1`) so that rollback is one edit. |
| `DATABASE_URL` | yes | `jdbc:postgresql://<host>:5432/<db>?sslmode=require` |
| `DATABASE_USERNAME` | yes | Database user. Give it rights on its own database only. |
| `DATABASE_PASSWORD` | yes | At least 16 characters and not a well-known default, or the API does not start. |
| `APP_PUBLIC_BASE_URL` | yes for Steam | `https://<API_DOMAIN>`, used for Steam sign-in return links. |
| `PORT` | no | Port inside the container, keep `8080`. |
| `APP_CORS_ALLOWED_ORIGINS` | no | Comma-separated exact `https://` origins that may call the API from a browser. Leave it empty: the phone app and the admin site do not need CORS. A `*` or a plain `http://` origin stops the start-up. |
| `SERVER_FORWARD_HEADERS_STRATEGY` | no | `native` (default): `X-Forwarded-For` and `X-Forwarded-Proto` are trusted only from private and loopback addresses, which covers Caddy on the Docker network. Rate limits then see the real client address, and HSTS is sent. Set it to `none` only when nothing sits in front of the API. |
| `APP_CHECKIN_TOKEN_SECRET` | for QR check-in | At least 32 characters. If empty, QR check-in answers `CHECK_IN_UNAVAILABLE`. |
| `APP_METRICS_TOKEN` | no | At least 32 characters, used by a Prometheus scraper ([monitoring-and-logs.md](monitoring-and-logs.md)). In production a shorter value stops the start-up. |
| `APP_MAIL_PROVIDER`, `APP_MAIL_FROM`, `SMTP_*` | for email | See [email-and-sms.md](email-and-sms.md). With `smtp` and `SMTP_AUTH=true`, `SMTP_PASSWORD` is required. |
| `APP_SMS_PROVIDER` | no | `disabled`. Never `logging` in production: that provider writes codes to the log (the API warns at start-up). |
| `APP_FACEIT_API_KEY` | no | FACEIT Data API server key. |
| `APP_IDENTITY_VERIFICATION_ENABLED` | no | Stays `false` until the legal review is done (AC-23). |
| `APP_ACCOUNT_DELETION_GRACE_PERIOD` | no | ISO-8601 duration, default `P30D`. |

The sign-in and one-time-code rate limits are in `application.yml` (`app.rate-limit.*`). Spring Boot also reads them
from variables such as `APP_RATELIMIT_LOGINPERIP_MAX=30`. The values are explained in
[../security-review.md](../security-review.md).

## First deployment

```bash
git clone <your copy of the repository> ekipa && cd ekipa
cp infra/.env.example infra/.env
chmod 600 infra/.env
nano infra/.env                       # replace every CHANGE_ME
export TAG=$(date +%Y-%m-%d)-1
docker build -t ekipa-api:$TAG services/api
sed -i "s/^EKIPA_API_IMAGE=.*/EKIPA_API_IMAGE=ekipa-api:$TAG/" infra/.env
docker compose -f infra/docker-compose.prod.yml --env-file infra/.env up -d
docker compose -f infra/docker-compose.prod.yml --env-file infra/.env ps     # api: healthy, caddy: running
```

If the API keeps restarting, read its log:
`docker compose -f infra/docker-compose.prod.yml --env-file infra/.env logs api --tail 50`. A line with
`Production start refused` names each variable to fix.

Then create the first super admin with [super-admin-bootstrap.md](super-admin-bootstrap.md).

## Check that it works

```bash
curl -s https://<API_DOMAIN>/actuator/health                        # {"status":"UP"}
curl -sI https://<API_DOMAIN>/actuator/health | grep -i -E 'strict-transport|content-security'
curl -s "https://<API_DOMAIN>/v1/activities?locale=en" | head -c 200
```

Then follow the pilot flows in the app (register, verify, profile, find a player, create and join a match, check in,
report, delete account). `PilotAcceptanceTest` runs the same journey automatically on every `npm test`.

## Update to a new version

1. Back up the database first, or check that the provider's backup from the last hour exists
   ([backup-restore.md](backup-restore.md)). Migrations only move forward.
2. `git pull`, build with a new tag, set `EKIPA_API_IMAGE` to that tag, and run `docker compose ... up -d`.
   Compose replaces the API container. Expect a short break of about one minute while the new one starts and
   migrates; Caddy answers 502 until it is up.
3. Check `/actuator/health` and sign in with the app. If something is wrong, follow [rollback.md](rollback.md).

## What the automatic tests cover

- `ApiDockerImagePostgresTest` builds this image and starts it on the production profile with `infra/.env.example`
  filled in. It runs with a read-only file system as in the compose file, against PostgreSQL 16, and waits until
  `/actuator/health` answers UP. It also checks that Flyway applied every migration, that the server runs as a
  non-root user, and that the image refuses to start with a default database password. It runs inside `npm test`
  whenever Docker is available, and CI requires it.
- `ProductionComposeFileTest` checks the compose file: the API is built from this Dockerfile, takes its settings
  only from `.env`, is not published on a host port and runs read-only.
