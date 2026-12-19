## 1. Implementer tasks

Order: 1.1 migration, then 1.2 and 1.3 (either order), then 1.4, then 1.5. One commit per group. Do not edit `tester-*` files. Run `pnpm -r typecheck` (vitest does not typecheck).

### 1.1 Migration

- [x] 1.1.1 `packages/backend/migrations/0030_sessions.sql` as in design.md: `sessions`, two indexes, `people.groups`, the backfill. The job creation column is `created_at` (check `0016_alerts_reports.sql`).
- [x] 1.1.2 Update every test that pins the migration list or the last number (search for `0029_rp_logout`).

### 1.2 Sessions (M2)

- [x] 1.2.1 `packages/backend/src/auth/oidc.ts`: give `OidcRuntime` a small store (`insert(sid, personId, ttlSeconds)`, `exists(sid)`, `delete(sid)`, `sweep()`), SQL against the pool with `now()`. `sessionCookie` inserts the row (sweep first); the callback awaits it and a failure fails the sign-in like a failed token exchange (`oidc_failed` notice, nothing set).
- [x] 1.2.2 `actorOfSession` becomes async: the existing checks, then `exists(sid)`; a store error propagates (not `401`). Update the one caller in `auth/index.ts` and the use in `/auth/logout`.
- [x] 1.2.3 `/auth/logout`: after the CSRF check, `delete(sid)` before the clearing cookie; on failure answer an error and do not clear the cookie.
- [x] 1.2.4 `packages/backend/src/config.ts`: `SESSION_TTL` 300 to 86400, error text names the variable. `docs/configuration.md` (the `SESSION_TTL` row says 86400).
- [x] 1.2.5 `docs/security.md` ("Stale sessions": a session can now be ended on the server; the role is as old as the sign-in, one day at most; the SQL to end one person's sessions), `docs/threat-model.md` line 93 and the row on stale sessions, `docs/operations.md` (the SQL). `CHANGELOG.md`: everyone signs in once after the upgrade.
- [x] 1.2.6 Update the existing tests that build a session cookie by hand or read the TTL bound: `test/auth.test.ts`, `test/access.integration.test.ts`, `test/oidc-provider.integration.test.ts`, `test/rp-logout.integration.test.ts`, `test/tester-*logout*`, `test/tester-sign-in-page.integration.test.ts` depend on the session or the bound; fix those that fail, only in non-`tester-*` files (report a failing `tester-*` file to the owner).

### 1.3 Live creator check (M3)

- [x] 1.3.1 `packages/backend/src/auth/people.ts`: `upsertPerson` and `touchPerson` take and write `groups` (the actor's `groups`); the callback's `onSignIn` and `auth/routes.ts` pass them; `touchPerson` call in `auth/index.ts` passes `who.groups`.
- [x] 1.3.2 `packages/backend/src/jobs/lease.ts` `creatorsLost`: for `created_by_kind = 'user'` read `people.role` and `people.groups` (LEFT JOIN, NULL fails closed); drop the `d.access = 'restricted'` filter for the claim and the recheck (keep `asRestricted` for `jobsAtRisk`). Update the doc comment.
- [x] 1.3.3 `packages/backend/src/api/jobs.ts` `refuseLostCreator`: use the same helper (one function for the three callers), no early return on `open`.
- [x] 1.3.4 Update `docs/security.md` ("Jobs", the "What remains" paragraph, "Jobs and restricted dashboards"), `docs/threat-model.md`, `docs/api.md` (the `409 access_lost` text if it names restricted dashboards only).
- [x] 1.3.5 Update the pins that the old rule made true: `test/resource-access-jobs-claim.integration.test.ts`, `test/resource-access-jobs-pause.integration.test.ts`, `test/resource-access-jobs-routes.integration.test.ts`, `test/resource-access-lists-jobs.integration.test.ts`, `test/resource-access-restrict.integration.test.ts`, `test/runner.test.ts`, `test/alert-held.test.ts`, `test/upgrade-0016.integration.test.ts`. Scenarios "Only restricted dashboards are checked", "A NULL stored role" and "A non-admin change does not refresh the stamp" (`resource-access` spec) are replaced; search for `created_by_role` and `restricted dashboards only`.
- [x] 1.3.6 No change to `email-channel` or `notify/*` (the warning exists). Do not add a source `use` check.

### 1.4 Compose passwords

- [x] 1.4.1 `deploy/compose.yaml`: the six uses (lines 17, 47, 48, 73 to 75) become `${PANELOOM_*_PASSWORD:?set ... (openssl rand -hex 16)}`; fix the header comment (line 4).
- [x] 1.4.2 The quick start line in `README.md` (line 31), `docs/install.md` (14), `docs/deploy-guide.md` (172, 176), `deploy/README.md` (8 to 18, 73): write all five variables once; delete "keep dev-only defaults"; add the old-install note (old values in `deploy/.env`, or `ALTER ROLE`). `deploy/postgres-init/01-sandbox.sh` comment (line 4).
- [x] 1.4.3 `docs/configuration.md` lines 89 to 91: required, no default.
- [x] 1.4.4 `scripts/smoke-compose.sh` lines 10 to 14: generate the three passwords for the run (`openssl rand -hex 16`, unless given), export them, never print them. `.github/workflows/ci.yaml` line 499: pass the three passwords. `scripts/upgrade-store.sh` lines 91 and 123: pass `unused` for the three passwords like the token and key, so `compose config` still works. `scripts/upgrade-store-test.sh` already sets all five; check it still passes. `scripts/restore-test.sh` does not read the Compose file (no change).
- [x] 1.4.5 `scripts/scan-secrets.allow` line 3: keep the entry only if a tracked file still holds `paneloom-dev-only` (the CHANGELOG, `upgrade-store` tests do); check `scripts/scan-secrets.sh` passes.
- [x] 1.4.6 Tests that read the file: `test/repo.test.ts` (lines 258 to 288: add that the three variables use `:?`, and that `dev-only` is absent from `compose.yaml`), `test/tester-release-docs.test.ts` (line 165, the variable list), `test/docs.test.ts` (line 151), `test/tester-postgres-19.test.ts` (the `compose.yaml` reads; the `--allow-dev-passwords` tests stay).
- [x] 1.4.7 Active change `openspec/changes/release-images` reads `deploy/compose.yaml`; check its tasks and override file for the three defaults and tell the owner if they clash.

### 1.5 Close

- [ ] 1.5.1 At archive, apply the "replaces" sentences to the main specs (`resource-access`, `oidc-login` "Configuration and discovery", `compose-quickstart`, `deploy-examples`) so no old sentence stays.
- [x] 1.5.2 Scoped checks: backend unit tests for `auth`, `jobs`, `config`, `repo`, `docs`; integration tests with a Postgres container for the files in 1.2.6 and 1.3.5; `scripts/smoke-compose.sh` (Docker); `scripts/scan-secrets.sh`; `pnpm -r typecheck`.

## 2. Black-box tester tasks

Written from the delta specs only, in new `tester-*` files, not from the implementation. Servers on `127.0.0.1`; stop what you start; check `ps` for orphan `cli.js serve`.

- [ ] 2.1 `packages/backend/test/tester-session-store.integration.test.ts`, with the fake issuer used by `oidc-provider.integration.test.ts`: sign in, a `sessions` row exists with the cookie's `sid` and the person's id; a request is `200`; valid `POST /auth/logout` deletes the row and the copied cookie is `401`; a refused logout (no CSRF) keeps the row; deleting the row with SQL makes the next request `401` and another session of the same person still `200`; a row past `expires_at` is `401`; a sign-in sweeps an expired row; a cookie from before (sealed with the same key, no row) is `401`; a store error is not `401` (stop the pool or revoke the table, expect `5xx`).
- [ ] 2.2 Same file or `tester-session-ttl.test.ts`: `SESSION_TTL=86400` starts, `86401` and `604800` exit `1` naming `SESSION_TTL`; `AUTH_MODE=token` reads and writes no `sessions` row.
- [ ] 2.3 `packages/backend/test/tester-jobs-live-creator.integration.test.ts`: a person creates a report; set `people.role` to `viewer` with SQL, claim: paused `access_lost`, one `job` audit entry, no delivery; on an open dashboard and on a restricted one; a creator whose edit comes only from a group grant, `people.groups` without the group: paused; no `people` row: paused; a creator who is still `editor`: runs; a token creator and the static token are as before; `POST .../test` answers `409 access_lost` in the same cases and sends nothing; resuming by a caller with `edit` pauses again at the next claim.
- [ ] 2.4 `packages/backend/test/tester-migration-0030.integration.test.ts`: from a store at `0029` with a person whose `people.role` is NULL and two jobs with different stamps, the migration gives the person the newest job's role and groups; a person with a role is untouched; the first claim after the migration does not pause the job.
- [ ] 2.5 `packages/backend/test/tester-compose-passwords.test.ts` (Docker for `compose config`, else parse the YAML): each of the three variables unset gives a non-zero exit naming it; all five set gives `0`; `dev-only` does not appear in `deploy/compose.yaml`; the quick start line in the four docs writes five variables and does not replace an existing `deploy/.env`.
- [ ] 2.6 Run `scripts/smoke-compose.sh` and `scripts/upgrade-store-test.sh` (Docker, own project names only) and report.
