# Development seed accounts (DEVELOPMENT ONLY)

> **Development only.** These accounts, the password below and the seeded posts and matches exist only in a local
> database started with the `dev` profile. Production and the `test` profile never load them. The password is a
> published sample value, not a secret: never reuse it anywhere else.

## How the seed is loaded

- Folder: `services/api/src/main/resources/db/dev-seed/`, added to `spring.flyway.locations` only in
  `application-dev.yml`. `application.yml` (prod) and `src/test/resources/application-test.yml` do not list it.
- `R__dev_pilot_venues.sql`: five sample venues (Skopje, Tetovo, Ohrid).
- `afterMigrate__dev_players_posts_matches.sql`: a Flyway `afterMigrate` callback, so it runs after **every** migrate
  of the dev profile (every API start). It is idempotent:
  - players, profiles and sports are inserted only when missing; the seed accounts are set back to verified with the
    password below;
  - "looking to play" posts that expired (or expire within an hour) are replaced, open ones are kept;
  - seed matches that started (or start within 15 minutes) are replaced, upcoming ones are kept with the players who
    joined them.
  All times are relative to the database clock (`CURRENT_TIMESTAMP + INTERVAL ...`), so Home, Search and Matches
  are never empty on a fresh or old dev database.
- Tests opt in explicitly: `DevSeedTest` (H2) and `DevSeedPostgresTest` (PostgreSQL) set the locations themselves.

Start the API with the seed:

```
docker compose -f infra/docker-compose.yml up -d
mvn -f services/api/pom.xml -Dspring-boot.run.profiles=dev spring-boot:run
```

## Password (all seed accounts)

`Ekipa-dev-only-2026`

Only its BCrypt hash (cost 12, the app's `PasswordEncoder`) is stored in the SQL file.

## Accounts

Sign in with the email. All accounts are verified and public.

| Email | Username | Display name | City | Locale | Sports |
|---|---|---|---|---|---|
| arber_tr@dev.ekipa.test | arber_tr | Arbër Hoxha | Tirana | sq | football, basketball |
| elira_tr@dev.ekipa.test | elira_tr | Elira Dervishi | Tirana | sq | volleyball, tennis |
| klea_tr@dev.ekipa.test | klea_tr | Klea Mema | Tirana | en | football, padel |
| drilon_pr@dev.ekipa.test | drilon_pr | Drilon Berisha | Prishtina | sq | football, counter-strike-2 |
| vlora_pr@dev.ekipa.test | vlora_pr | Vlora Gashi | Prishtina | en | basketball |
| blerim_pr@dev.ekipa.test | blerim_pr | Blerim Morina | Prishtina | sq | football, table-tennis |
| marko_sk@dev.ekipa.test | marko_sk | Марко Стојановски | Skopje | mk | football, basketball |
| ana_sk@dev.ekipa.test | ana_sk | Ана Петровска | Skopje | mk | volleyball, tennis |
| besnik_sk@dev.ekipa.test | besnik_sk | Besnik Ademi | Skopje | sq | football, counter-strike-2 |

The `.test` domain is reserved, so no email can ever be delivered to these addresses.

None of the nine players has a team-creator licence or a staff role. `admin_dev@dev.ekipa.test` (same password) is a development SUPER_ADMIN for the admin site. To try official team creation, grant a licence from
the admin site (or `POST /v1/admin/team-creator-licenses` as a super admin, see `super-admin-bootstrap.md`).

## Seeded content

- 6 open "looking to play" posts (Tirana, Prishtina, Skopje; football, padel, CS2, basketball, volleyball), expiring
  12 to 60 hours after the API started.
- 8 open casual matches, starting 2 to 28 hours after the API started (so "today" and "tomorrow"), each with a
  city, a place and a format (`1v1` to `6v6`). The two Skopje matches point at the dev venues "Dev Arena Karposh" and
  "Dev Sports Hall Center".

Note: matches starting "today" are 2, 3, 4 and 5 hours after start-up. Late in the evening some of them fall on the
next calendar day; restart the API (or wait) for a fresh set.

## Resetting

To start completely fresh, drop the dev database volume (`docker compose -f infra/docker-compose.yml down -v`) and
start the API again.
