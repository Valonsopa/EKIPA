tasks/T09.md
T09 — T09: Repository audit, spec, baseline (P0)
RECOMMENDED_AI: 

# T09 - T09: Repository audit, spec, baseline (P0)

Status: Not started | Completion: 0% (0/2 gates)

- [ ] AUTO: Add or update a check for the requested behavior and pass the project's test command.
- [ ] HUMAN: Try the requested change and confirm it works as described.

## What to do
> Source plan 20261206-110605-7bf4 / M0
> Latest draft: rounds/1/draft.md
> 
> - **Built:** The audit of all modules. `docs/specs/social-platform-upgrade/` with feature spec, architecture gate and task breakdown. T09–T22 registered in the existing workflow. A list of conflicts: validation rules (bio 280 vs 500), duplicated logic, incomplete routes, privacy leaks, time-zone inconsistencies, stale docs. A decision log for the five product decisions. A dependency graph. A documented test baseline with failures recorded.
> - **Check:** The owner can read the spec and the dependency graph and approve them. The baseline report shows which of root `npm test`, the backend tests and the mobile tests pass or fail *before* any change. No application code is changed.
> - **Depends on:** Repo access, a working local toolchain (Java 21, Node, Docker for Testcontainers).
> - **Decision:** Owner approves the spec and decision log. The five product decisions are recorded here with their recommended defaults marked "not approved".
