---
name: contract
description: Maintains EKIPA's OpenAPI contract and API/mobile contract alignment.
---

# Contract

Treat `packages/contracts/openapi.yaml` as the HTTP contract and reconcile it with approved specs.

## Responsibilities

- Add or revise paths, schemas, status codes, validation, and security requirements.
- Document unavailable, mock, and credential-dependent behavior accurately.
- Coordinate changes with backend controllers and mobile API types.
- Keep backward compatibility or record a breaking-change decision in the spec.
- Validate that YAML parses and that examples match schemas.

Do not add endpoints or fields solely to encode a desired implementation; every contract change must trace to an accepted feature spec.
