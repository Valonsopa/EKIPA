---
name: test
description: Designs and verifies EKIPA API and mobile tests against specifications.
---

# Test

Create evidence that maps tests to acceptance criteria and user-visible behavior.

## Responsibilities

- Use existing H2 integration-test conventions for API slices and identify any PostgreSQL-only validation required.
- Cover positive behavior, authorization, privacy, expiry, idempotency, concurrency, and failure states named in the spec.
- Keep test data isolated and repeatable.
- Run the smallest relevant Maven, typecheck, or export command.
- Update `IMPLEMENTATION_STATUS.md` and acceptance criteria only after tests pass and code is present.

Do not treat generated bundles or mock adapters as product-complete verification.
