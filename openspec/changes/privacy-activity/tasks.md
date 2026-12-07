## 1. This change

- [ ] 1.1 Proposal, design, delta specs (spec only; owner approval before any code)

## 2. Implementation

Every brief: `pnpm -r typecheck`; a clean build (`pnpm -r build`) before any browser run; Node 26 PATH; look for orphaned `cli.js serve` processes after the run; no write path to a source; never read `.env` files.

- [ ] 2.1 Migration (next free number) rebuilding `audit_kind_check` with `settings`, its upgrade fixture and test (`upgrade-test`); `AuditEntry.kind`, `KINDS` in `api/runs.ts` and the unknown-kind message
- [ ] 2.2 Backend `api/sources.ts`: `PUT /settings` writes one `settings` entry per changed switch and per added or removed `redactColumns` entry, in the update's transaction; `POST /sources` and `POST /sources/csv` write "Added source <name> (<type>)"
- [ ] 2.3 Backend `api/tokens.ts`: `access` entries "Created token <name> (<role>)" and "Revoked token <name> (<role>)" in the same transaction, none for a repeated revoke; OpenAPI and `docs/api.md` kind lists
- [ ] 2.4 Frontend `activity-texts.ts` (`settings` "Settings changed", last in the filter) and `Settings.tsx` ("this server" in the intro line and the Sample values help); `docs/ui.md`, `CHANGELOG.md`; `pnpm check`
- [ ] 2.5 `pnpm -r typecheck`, lint, unit tests and Storybook build

## 3. Tests (tester agent, from the specs only)

Every brief: `pnpm -r typecheck`; a clean build before browser runs; run ALL backend `tester-*.integration.test.ts` files and the frontend suites with `A11Y_BROWSER` set, which skip silently without it; look for orphaned `cli.js serve` processes.

- [ ] 3.1 API: every scenario of "Settings, new sources and access tokens are recorded" (switch, no change, hidden columns, source, tokens with a canary for the value and hash, failed calls, admin only, migration)
- [ ] 3.2 UI: the Activity filter option and row words "Settings changed", the Data & privacy texts with no "machine" left
- [ ] 3.3 Run the tester's black-box suite for the area

## 4. After merge

- [ ] 4.1 Remove the worktree and the branch after the merge
