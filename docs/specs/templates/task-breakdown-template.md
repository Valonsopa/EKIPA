# Task breakdown: <feature>

- **Feature ID:** `<lowercase-kebab-case>`
- **Spec:** `docs/specs/<feature>/<feature>.md`
- **Status:** `proposed`

| ID | Track | Task | Dependencies | Acceptance evidence |
|---|---|---|---|---|
| TASK-01 | Spec |  | None |  |
| TASK-02 | Contract |  | TASK-01 | OpenAPI YAML updated and parsed |
| TASK-03 | Backend |  | TASK-01, TASK-02 | Integration tests pass |
| TASK-04 | Mobile |  | TASK-02, TASK-03 | Typecheck/export pass |
| TASK-05 | Test |  | TASK-03 | Acceptance criteria mapped |
| TASK-06 | Security/privacy |  | TASK-01 | Review recorded |
| TASK-07 | Release |  | TASK-03, TASK-04, TASK-05, TASK-06 | CI and status evidence complete |

## Definition of done

- [ ] Spec accepted
- [ ] Architecture gate approved
- [ ] OpenAPI contract aligned
- [ ] Database migration and constraints present
- [ ] Backend tests pass
- [ ] Mobile tests/typecheck pass, if in scope
- [ ] Security/privacy review passed
- [ ] Implementation status updated only with evidence
