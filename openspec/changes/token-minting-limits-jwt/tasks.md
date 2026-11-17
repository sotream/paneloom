## 1. Backend

- [x] 1.1 `actorOfJwt` carries `expiresAt`; `POST /tokens` caps on `expiresAt` presence
- [x] 1.2 Integration test (fails on main): JWT with exp in 5 minutes; omitted, no cap on session

## 2. Docs

- [x] 2.1 `docs/api.md`, `docs/security.md`, `CHANGELOG.md`
- [x] 2.2 `pnpm check`, `pnpm build`, access integration tests
