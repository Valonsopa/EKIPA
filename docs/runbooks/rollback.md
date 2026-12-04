# Roll back the EKIPA API (T08)

Use this when a new version misbehaves after [deploy.md](deploy.md). Rolling back means running the previous image
tag again. Flyway migrations only move forward, so what you do about the database depends on the release.

## You need to provide

- [ ] The previous image tag (keep the last three images on the server: `docker image ls ekipa-api`).
- [ ] Access to your PostgreSQL provider's console, in case a restore is needed ([backup-restore.md](backup-restore.md)).

## 1. The new version added no migration (the usual case)

```bash
sed -i "s/^EKIPA_API_IMAGE=.*/EKIPA_API_IMAGE=ekipa-api:<previous tag>/" infra/.env
docker compose -f infra/docker-compose.prod.yml --env-file infra/.env up -d api
curl -s https://<API_DOMAIN>/actuator/health
```

## 2. The new version added a migration (`V<n>__*.sql`)

Every migration in this repository so far only adds tables, columns or rows that older code ignores. In that case the
previous image runs against the newer schema, so step 1 is enough. Flyway in the old image sees a newer applied
migration it does not know about, and the server still starts: Flyway's default `ignoreMigrationPatterns`
(`*:future`) accepts migrations newer than the code.

If the release notes say a migration **changed or removed** something the old code needs:

1. Stop the API: `docker compose -f infra/docker-compose.prod.yml --env-file infra/.env stop api`.
2. Restore the database to the backup taken just before the deployment ([backup-restore.md](backup-restore.md)).
   Data written since then is lost, so tell the pilot users.
3. Start the previous image as in step 1.

Never edit an applied migration or delete rows from `flyway_schema_history` by hand. Fix forward with a new
migration instead.

## 3. Phone app

A store build cannot be rolled back on people's phones. Keep the API backward compatible with the app version in
the stores. If a broken app version is live, stop its rollout in Google Play Console (or remove it from sale in App
Store Connect) and submit a fixed build ([app-store-submission.md](app-store-submission.md)).
