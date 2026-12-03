tasks/T06.md
T06 — Safety and privacy: reports, moderation and account deletion
RECOMMENDED_AI: claude claude-opus-5-5, high reasoning

# T06 - Safety and privacy: reports, moderation and account deletion

Status: Not started | Completion: 0% (0/4 gates)

Recommended AI: claude claude-opus-5-5, high reasoning

- [ ] AUTO: Server tests cover reports (of users, posts, matches and teams), the review states, moderator actions (warn, mute, suspend, dismiss) and appeals, with only moderators or super-admins allowed to act (AC-19); `npm test` passes
- [ ] AUTO: Server tests cover account deletion: request, grace period, cancellation, then anonymisation or removal of personal data with sessions revoked, while match and tournament history stays consistent (AC-25); `npm test` passes
- [ ] AUTO: Admin Jest tests cover the moderation queue page and the actions on a report (with the API mocked); `npm test` passes
- [ ] HUMAN: Report a test user from the phone app, open the report in the admin moderation queue, take an action, file an appeal as that user, and request account deletion. Confirm that each step behaves correctly

## Objective
Make the platform safe to open to the public. Users can report people and content. Moderators review reports in the admin site, and users can appeal decisions (AC-19). Users can delete their account, and their personal data is properly removed (AC-25).

## Notes for the builder
- Add roles to the server: `MODERATOR` next to the existing super-admin. Enforce them on the server, never only in the UI.
- Keep an audit log of every moderation action (who, what, when, why).
- Deletion: a scheduled job runs after the grace period. Write down in `docs/` which data is deleted and which is kept as anonymised history, and why.
- Admin site: add a moderation queue page under `apps/admin/src/app/`, reusing the existing login and session handling from the license console.
- Mobile: add a "Report" action on profiles, posts, matches and teams, plus "Delete my account" in the profile settings.
- Update `openapi.yaml`, i18n (sq, mk, en), and AC-19 and AC-25 in `docs/IMPLEMENTATION_STATUS.md`.
