## 1. Actor and roles

- [ ] 1.1 `src/auth/actor.ts`, the auth hook resolving an actor, a `requireRole` guard on every route, the permission table in one place (specs `auth-modes`, `roles`)
- [ ] 1.2 Config: `AUTH_MODE` and the OIDC variables, fail-fast validation, `ENV_VARS` and `docs/configuration.md` (spec `auth-modes`)
- [ ] 1.3 Audit `actor`, migration for the column, `GET /api/v1/session` returns the actor (specs `roles`, `auth-modes`)

## 2. API tokens

- [ ] 2.1 Migration `0003_access.sql`, `src/auth/tokens.ts`, `/api/v1/tokens` routes and OpenAPI (spec `api-tokens`)

## 3. OIDC

- [ ] 3.1 `src/auth/jwt.ts` (validation, JWKS cache) with the forgery corpus (spec `oidc-login`)
- [ ] 3.2 `src/auth/oidc.ts` (discovery, login, callback, session cookie, logout, CSRF) and an in-process fake issuer for tests (spec `oidc-login`)

## 4. App and docs

- [ ] 4.1 Frontend: sign-in in `oidc` mode, role-aware controls, token management screen for admins (specs `oidc-login`, `roles`)
- [ ] 4.2 `docs/security.md`, `docs/configuration.md`, `docs/api.md`, `docs/threat-model.md` rows and the "Not covered" list, `docs/release-checklist.md`, `CHANGELOG.md`

## 5. Closing

- [ ] 5.1 `pnpm check`, the integration run and the Compose smoke test pass; CI is green
