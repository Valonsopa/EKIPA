tasks/T05.md
T05 — Esports linking and identity switch
RECOMMENDED_AI: claude claude-opus-5-5, high reasoning

# T05 - Esports linking and identity switch

Status: Not started | Completion: 0% (0/4 gates)

Recommended AI: claude claude-opus-5-5, high reasoning

- [ ] AUTO: Server tests cover Steam OpenID 2.0 linking: correct return-URL and nonce checks, verification of the assertion with Steam (mocked HTTP), rejection of tampered or replayed responses, and one Steam account per user (AC-21); `npm test` passes
- [ ] AUTO: Server tests prove that FACEIT stats return an explicit "unavailable" state when the API key is missing, the API fails or there is no data, and never invent values (AC-22); `npm test` passes
- [ ] AUTO: Server tests prove that identity verification endpoints are switched off by default and return a clear "not available" response in the production profile (AC-23); `npm test` passes
- [ ] HUMAN: In the app, link a Steam account (using a real Steam login if a key is configured, or the documented dev setup), and confirm that FACEIT stats show "unavailable" when no data exists

## Objective
Let esports players link their Steam account through Steam's official login, and show FACEIT stats when they are available. Identity verification exists only behind a switch that is off until the legal review is done (AC-21 to AC-23).

## Notes for the builder
- Steam: use OpenID 2.0 with `check_authentication` against `https://steamcommunity.com/openid/login`. Never trust the claimed ID without that check. The Steam Web API key (optional, for profile data) comes from an environment variable.
- FACEIT: a `FaceitClient` interface with an `UnavailableFaceitClient` default. Use timeouts and cache results briefly.
- Mobile: open the Steam login in `expo-web-browser` / auth session, and come back through a deep link.
- Identity: a feature flag defaulting to false. Store no identity documents in this task.
- Document the environment variables in `docs/`. Update `openapi.yaml` and i18n (sq, mk, en).
- Update AC-21 to AC-23 in `docs/IMPLEMENTATION_STATUS.md`.
