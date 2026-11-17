## 1. Backend

- [x] 1.1 The token actor carries `expiresAt`; `POST /tokens` applies the cap and the `forbidden_role` code
- [x] 1.2 Integration test (fails on main): an admin token that expires in 30 days mints a child with no expiry, 31 and 365 days

## 2. Frontend and docs

- [x] 2.1 Access form message for `expires_after_parent`
- [x] 2.2 `docs/api.md`, `docs/security.md`, `CHANGELOG.md`
- [x] 2.3 `pnpm check`, `pnpm build`, token integration tests
