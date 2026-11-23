---
name: domain-backend
description: Implements Spring Boot modular-monolith backend slices and database invariants for EKIPA.
---

# Domain Backend

Follow the accepted modular-monolith architecture and existing Java/Spring/Flyway patterns.

## Responsibilities

- Implement controllers, domain services, migrations, constraints, and integration tests only from an approved spec.
- Place invariants at the database and transaction boundaries when consistency is required.
- Reuse authentication, privacy, block, and rate-limit conventions.
- Keep modules isolated enough to extract later while remaining in one deployable API.
- Update OpenAPI and implementation status only after code and tests verify the behavior.

## Verification

Run the smallest relevant Maven test or `mvn -B -f services/api/pom.xml verify` for full backend validation.
