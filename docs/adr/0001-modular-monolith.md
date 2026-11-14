# ADR 0001: Modular monolith and repository layout

- **Status:** Accepted
- **Date:** 2026-11-14

## Context

EKIPA needs strongly consistent operations for future team membership, match capacity, and ranking updates while its pilot scope and operating model are still being validated. The product specification recommends a modular monolith with clear domain boundaries, PostgreSQL, React Native/Expo, and a Next.js admin application.

## Decision

Use one Spring Boot API and PostgreSQL database for the backend, an Expo React Native application for mobile, and keep OpenAPI contracts and shared localization in separate packages. Start with an independently testable activity-catalog module. Add further modules within the API before considering service extraction.

## Consequences

- The first milestone can ship and test a real public catalog without prematurely creating distributed systems.
- Database constraints and transactions will own invariants as identity, teams, matches, and rankings are added.
- Admin web, authentication, observability, and later modules remain explicit roadmap work; their presence is not implied by this decision.
