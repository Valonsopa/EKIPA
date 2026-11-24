# Task breakdown: team creator license administration

- **Feature ID:** `team-creator-license-admin`
- **Spec:** `docs/specs/team-creator-license-admin/team-creator-license-admin.md`
- **Status:** `verified`

| ID | Track | Task | Dependencies | Acceptance evidence |
|---|---|---|---|---|
| TASK-01 | Contract | Define super-admin license grant, list, and revoke endpoints | Spec | OpenAPI YAML parses |
| TASK-02 | Database | Add database roles, revocation metadata, and append-only license events | Spec | Flyway migration applies in tests |
| TASK-03 | Backend | Implement database-backed authorization and transactional license management | TASK-01, TASK-02 | API integration tests pass |
| TASK-04 | Eligibility | Exclude revoked licenses from official-team creation | TASK-02 | Team creation integration test |
| TASK-05 | Release | Update implementation evidence and verify repository CI commands | TASK-01, TASK-02, TASK-03, TASK-04 | Full API verification and OpenAPI parse |

## Definition of done

- [x] Spec and contract agree
- [x] Database migration preserves existing licenses and constraints
- [x] Super-admin authorization and audit behavior are covered by tests
- [x] Revoked/expired licenses no longer qualify for team creation
- [x] Implementation status updated only after verification
