tasks/T07.md
T07 — Full admin panel and monitoring
RECOMMENDED_AI: opencode opencode/deepseek-v4.1-flash-free

# T07 - Full admin panel and monitoring

Status: Not started | Completion: 0% (0/4 gates)

Recommended AI: opencode opencode/deepseek-v4.1-flash-free

- [ ] AUTO: Server tests cover the admin endpoints for user, content, match and tournament management (list, filter, view, suspend/restore, cancel) and prove that non-admins get 403; `npm test` passes
- [ ] AUTO: Server tests prove that `/actuator/health` and the metrics endpoint work, that logs are structured JSON with a request id, and that no secrets or passwords appear in the log output; `npm test` passes
- [ ] AUTO: Admin Jest tests cover the users, content, matches and dashboard pages (with the API mocked); `npm test` passes
- [ ] HUMAN: Sign in to the admin site, find a test user, suspend and restore them, cancel a match, and look at the health dashboard. Confirm that the admin site is clear and usable for running the platform

## Objective
Complete the admin website, so that the team can manage users, content, matches and tournaments without touching the database. Add monitoring (health checks, metrics and structured logs), so problems in production are visible.

## Notes for the builder
- Server: Spring Boot Actuator (health, info, prometheus metrics), with management endpoints protected or bound to an internal port. JSON logging with a request-id filter.
- Admin endpoints live under `/admin/**` and require the super-admin or moderator role. Every write is audited (reuse the T06 audit log).
- Admin site: add navigation and pages for Users, Content, Matches, Tournaments and Dashboard, reusing `src/lib/admin-api.ts` and the existing session handling. Extend `scripts/smoke-check.mjs` to cover the new routes.
- Document how to read logs and metrics in a `docs/` runbook.
- Update `openapi.yaml` for the admin endpoints.
