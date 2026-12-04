# Back up and restore the EKIPA database (T08)

All state lives in PostgreSQL: accounts, matches, teams, tournaments, ratings, moderation, and the rate-limit
counters. The API container holds none, so backing up the database is backing up EKIPA.

## You need to provide

- [ ] Automatic daily backups with point-in-time recovery switched on at your PostgreSQL provider, kept for at least
      7 days (PROPOSED; your privacy policy may require a different period).
- [ ] A storage place for manual dumps outside the database provider (an encrypted bucket or drive) that only you can
      read.
- [ ] `pg_dump`/`pg_restore` 16 on a trusted machine, or run them from the `postgres:16` image as shown below.

## Manual backup (before every deployment)

```bash
docker run --rm -e PGPASSWORD -v "$PWD:/backup" postgres:16 \
  pg_dump --format=custom --no-owner --file=/backup/ekipa-$(date +%Y%m%d-%H%M).dump \
  "host=<db host> port=5432 dbname=ekipa user=<user> sslmode=require"
```

Set `PGPASSWORD` in your shell first (`read -s PGPASSWORD; export PGPASSWORD`) so the password does not end up in
the shell history. The dump holds personal data. Encrypt it (for example `gpg --symmetric`), store it as described
above, and delete it when its retention period ends. Accounts that are deleted later are also gone from new dumps,
but not from old ones, so do not keep dumps longer than the retention period in the privacy policy.

## Restore

1. Stop the API so nothing writes during the restore:
   `docker compose -f infra/docker-compose.prod.yml --env-file infra/.env stop api`.
2. Either use the provider's point-in-time restore into a **new** database, or restore a dump into an empty one:

   ```bash
   docker run --rm -e PGPASSWORD -v "$PWD:/backup" postgres:16 \
     pg_restore --no-owner --clean --if-exists --dbname="host=<db host> port=5432 dbname=ekipa_restore user=<user> sslmode=require" \
     /backup/ekipa-<date>.dump
   ```

3. Point `DATABASE_URL` in `infra/.env` at the restored database, and run the image that matches the backup's schema
   ([rollback.md](rollback.md)). Start the API:
   `docker compose -f infra/docker-compose.prod.yml --env-file infra/.env up -d api`. Flyway applies any newer
   migrations.
4. Check `/actuator/health`, sign in with a test account, and open a known match.

## Test the restore

Restore the latest backup into a scratch database once a month, and before the pilot starts. Run the API locally
against it with `DATABASE_URL` pointing there, then check that sign-in works. A backup that was never restored is not
known to work.
