# Configuration added by the social and competitive upgrade (T10 to T21)

Every value has a safe default. Nothing here is a secret; real provider credentials (storage, background removal, push) are **not wired in** and need a decision from the owner (D10).

| Setting (property / environment variable) | Default | Meaning |
|---|---|---|
| `ekipa.ready.default-hours` / `EKIPA_READY_DEFAULT_HOURS` | `2` | Length of a "Ready to Play" session when the phone sends none. Proposed default D1, not approved. |
| `ekipa.ready.allowed-hours` / `EKIPA_READY_ALLOWED_HOURS` | `1,2,4,8` | Lengths a player may choose. |
| `ekipa.xp.*` / `EKIPA_XP_*` | see `XpService` | XP values per event (D8, proposed, not approved). |
| `ekipa.ws.allowed-origins` / `EKIPA_WS_ALLOWED_ORIGINS` | empty | Browser origins allowed to open `/v1/ws`. Native apps send no Origin and are unaffected. |
| `ekipa.push.provider` / `EKIPA_PUSH_PROVIDER` | `disabled` | `disabled` keeps in-app notifications only. No push provider is implemented; registering device tokens works but nothing is sent. |
| `ekipa.media.provider` / `EKIPA_MEDIA_PROVIDER` | `disabled` | `disabled` makes `PUT /v1/me/portrait` answer 503 and store nothing. No object store is implemented. |
| `ekipa.media.local-dir` / `EKIPA_MEDIA_LOCAL_DIR` | `./.media` | Folder used when `ekipa.media.provider=local`. `local` is the default under the `dev` profile only and refuses to start under `prod`; it is not an object store. |
| `ekipa.media.background-removal` / `EKIPA_MEDIA_BACKGROUND_REMOVAL` | `disabled` | `disabled` keeps the uploaded picture as it is (`backgroundRemoved: false`). |

## Migrations added

V31 geographic catalog, V32 profile details, V33 ready-to-play sessions, V34 XP events, V35 messaging, V36 notifications, V37 team city and recruiting, V38 media assets, V39 friend-request privacy switch, V41 photo posts (`stories`, `story_views`, and `STORY` as a report target; plain SQL because V40 named the CHECK), V40 message reports (a Java migration, `services/api/src/main/java/db/migration/V40__report_message_target.java`: it adds `MESSAGE` to the report target CHECK, whose generated name differs between H2 and PostgreSQL, and adds `moderation_reports.evidence`). All are additive; none edits an earlier migration.

## Phone dependency

Photo posts (`/v1/stories`) use the same `ekipa.media.provider`: with `disabled` posting answers 503. Posts live 24 hours; expired posts and their files are removed when the story row loads (`StoryService.purgeExpired`). There is no scheduled cleanup yet, so files of posts nobody loads again stay until the next load.

`expo-image-picker` (photo library only; camera and microphone permissions are switched off in `app.json`) picks the portrait. Uploads still answer 503 until `ekipa.media.provider` points at a real store.

## Personal-data tables registered for account deletion

`player_profile_details`, `player_activity_preferences`, `player_xp_events`, `conversation_state`, `notifications`, `notification_preferences`, `device_tokens` (deleted by `user_id`); direct conversations and the person's messages; `media_assets` and the stored file (through `PortraitService.deleteFor`); `stories` with their files and `story_views` both as poster and as viewer (through `StoryService.deleteAllFor`); the copy of a reported message (`moderation_reports.evidence`) is cleared when its author's account is deleted, while the report itself stays as a moderation record. Team city and recruiting are team data, not personal data.
