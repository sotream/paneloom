The implementation starts only after the owner approves this change and after its open decisions (design, "Decided and still open") are answered; decisions 1 to 5 change tasks 1.2 to 1.6. Backend and API pull requests are separate, each one commit on its own branch, squash merged, each under about 1 500 changed lines (tests counted, generated files not). Feature code with small tests; a separate tester agent writes the black-box tests from the specs afterwards (group 5). The security-relevant tasks keep one reproducing test each in the same pull request. No AI attribution in a commit or pull request; no real credential, test values only; no billed model run by an agent; nothing here adds a write path to a data source.

Dependency order: `1 -> 2 -> 3`; `4` with each of `1` to `3`; `5` after `2`.

## 1. Backend (1 of 3, about 1 400 lines, then 1.9 to 1.11 as a second pull request)

- [ ] 1.1 `packages/backend/migrations/0017_resource_access.sql`: `access` on `dashboards` and `sources` (default `open`, check), `owner_id` on `dashboards` backfilled from the actor of version 1, `dashboard_grants` and `source_grants` (foreign key with `ON DELETE CASCADE`, unique on resource, principal kind and id, index on `(principal_kind, principal_id)`), `people`, `authorized_by` (and the grant id it names) on `jobs`, `audit_kind_check` with `access`. Test: the migration on a store at `0016` with data leaves every row `open` and every list and answer equal (the "An upgrade" scenario)
- [ ] 1.2 `packages/backend/src/auth/roles.ts`: `Actor.groups?`; `packages/backend/src/auth/oidc.ts`: `groupsOf(claims)` (cap 32 of 100 characters, sorted, deduplicated), the sealed session carries `groups`, the bearer JWT path sets them, `people` upsert at sign-in and, for a JWT, once per 10 minutes per id; `config.ts`: `OIDC_GROUP_CLAIM` (default the role claim), `RESOURCE_ACCESS_DEFAULT`. Tests: the scenarios of the `oidc-login` delta and "A very large claim" (cookie under 4 096 bytes), "No email"
- [ ] 1.3 `packages/backend/src/api/grants.ts` (new): the SQL predicates for visible dashboards, sources and jobs, `levelOf`, the table of needs per route (design 12), `Authorized<T>`. Pure unit tests of the level arithmetic: role as ceiling, group and user grants combined, owner, admin, token, `job`
- [ ] 1.4 `packages/backend/src/api/store.ts`: `findDashboard` and `findSource` take `{ actor, need }` (required), look up and filter in one statement, return the row with the caller's level, answer the existing `404` for no level and `403 forbidden` for a level below the need; `insertDashboard` sets `owner_id` and the default `access`; every caller in `api/dashboards.ts`, `export.ts`, `chat.ts`, `generate.ts`, `sources.ts`, `alerts.ts`, `reports.ts`, `jobs.ts`, `copy.ts` updated (typecheck proves none is missed)
- [ ] 1.5 Lists: `GET /dashboards` and `GET /sources` (visible rows, predicate before `ORDER BY ... LIMIT/OFFSET`, `dashboardCount` over visible dashboards, `restricted`), `GET /alerts`, `GET /reports`. Test: the "Lists leave hidden rows out" scenario with a generated set of restricted and open rows and several page sizes
- [ ] 1.6 `executeWidget` takes `Authorized<DashboardRow>`; the access lookup precedes the run slot, `takeSourceQuery` and any query; the export route the same. Test: the "No grant, no query" scenario (the source's recorded statements are empty, the budget unchanged)
- [ ] 1.7 The source grant (design 4): `use` required by generate, edit, chat, save, revert, create, source move, schema and suggestions, checked before `reserveModelTokens` and before `introspect`; Copy for AI cut to the widget's tables when the caller has no `use` (`copy.ts` gets the table list from the query). Tests: the three scenarios of "A dashboard grant runs what is saved", and that `schemaLines` of a cut copy names no other table
- [ ] 1.8 `packages/backend/src/api/grants-routes.ts` (new): the grants, access and `GET /people` handlers (closed body shapes, level caps, no self-change, owner not revocable, repeat grant is a change), the `access` audit entry in the same transaction, `paneloom_access_denied_total{resource,verb}` in `metrics.ts` and the `info` log line (no id asked for), the rows in `PERMISSIONS`
- [ ] 1.9 Jobs: creation and change need `edit`, `authorized_by` is recorded and re-stamped by an admin `PATCH`, `jobs/lease.ts` adds `access_lost` beside `revoked`, the runner pauses with `disabled_reason` `access_lost` and one `job` audit entry, `loadDashboard` in `jobs/handlers.ts` goes through the claim check. **Security: the reproducing test** that a revoked grant means no query and no queued message for the next fire, and that an owner's job survives
- [ ] 1.10 **Security: the reproducing tests** of the threat model, in `packages/backend/test/resource-access.integration.test.ts`: the IDOR table (every registered route with an `:id`, as a person with no grant and as one with `view`, status and body equal to an unknown id of the same shape), the listing and paging cases, the order-of-checks oracle (`400`/`409`/`422` bodies cannot tell hidden from unknown), escalation (viewer with `manage`, above-own level, own grant, owner revoke), a stale-grant case (a deleted grant is effective on the next request), the token principal, the static token and admin seeing everything
- [ ] 1.11 `pnpm check` through `heavy.sh`, then the backend integration tests through `heavy.sh`

## 2. API (2 of 3, about 700 lines)

- [ ] 2.1 `packages/backend/src/api/openapi.ts` and the contract tests (`api-contract`): the grants, access and people routes, the `access` object and `restricted`, the `403`/`404` answers, `authorizedBy` on jobs
- [ ] 2.2 `GET /session` unchanged (test); the dashboard and source views carry `access: { mode, level }`
- [ ] 2.3 `AuditEntry.kind` gains `access`; the audit reading route filters by it; the `text` shapes of the `audit-log` delta
- [ ] 2.4 Error and message strings of the new routes: fixed sentences, no id, no name of a hidden resource in any error
- [ ] 2.5 The completeness tests: the permission table has a row for every new route, and the table of needs has a row for every route with an `:id` (fails when one is missing)
- [ ] 2.6 `scripts` and the Compose and Kubernetes examples: nothing new is required; `RESOURCE_ACCESS_DEFAULT` and `OIDC_GROUP_CLAIM` appear in `docs/configuration.md` only (group 4)
- [ ] 2.7 **Security: the reproducing tests** for the API shape: a closed body (unknown key, wrong kind, `use` on a dashboard, `edit` on a source) is `400` and stores nothing; the `GET /people` result never holds an email; the answers of `PATCH`, `POST` and `DELETE` for another resource's grant id are `404 grant_not_found`; `token` mode: the static token sees every restricted resource and `GET /session` is byte-equal to before
- [ ] 2.8 `pnpm check` through `heavy.sh`, `pnpm build`

## 3. Frontend (3 of 3, about 900 lines; every item marked "waiting for the designer" starts after her screens and components)

- [ ] 3.1 `packages/frontend/src/api.ts`, `types.ts`: the new routes and types; a `404` of a resource that the app was showing returns to the list with the existing not-found screen (`screens/NotFound.tsx`); `403` keeps the fixed sentence of `roles`. No design change
- [ ] 3.2 The lists: nothing to draw; `Dashboards` and `Sources` show what the API returns. A dashboard whose source is not visible shows its title and a neutral source label (the source name is not available from `GET /sources/{id}`; use the name from Copy for AI only where it is already shown) and hides the source link. No design change
- [ ] 3.3 Waiting for the designer: the "Share" control on a dashboard (a dialog with the mode, the list of grants, a picker for a person from `GET /people` and for a group name, level select, revoke), shown only to a person's session with `manage`
- [ ] 3.4 Waiting for the designer: the source access section on the source screen (admin only: mode and the `use` list)
- [ ] 3.5 Waiting for the designer: a "restricted" mark on dashboard cards and rows, and the empty-state and error texts (a dashboard you lost access to; "you can view this dashboard but not edit it"). Texts written as proposals in the pull request for her to change
- [ ] 3.6 Controls follow the level: no edit, chat-send, save or delete control for a `view` caller; no generate or edit-with-AI control without `use` (the API answers it, the app does not show it). The app never writes a grant list or a group name to the URL or `localStorage`
- [ ] 3.7 Tests: component tests for the controls by level; the tester's browser suites run with `A11Y_BROWSER` set (they skip silently without it)

## 4. Docs (with each group)

- [ ] 4.1 `docs/api.md`: the routes, the shapes, the `403`/`404` rule, the example of a restricted dashboard and a group grant
- [ ] 4.2 `docs/security.md`: "Sign-in and roles" (roles are the ceiling; open and restricted; who may grant; the stale-session statements; the job rule); "What is not here yet" keeps only what remains
- [ ] 4.3 `docs/threat-model.md`: the rows of the design and the "Not covered" statements; each row names its test
- [ ] 4.4 `docs/configuration.md` (`RESOURCE_ACCESS_DEFAULT`, `OIDC_GROUP_CLAIM`), `docs/operations.md` (the metric, the log line, the migration and how to check it), `docs/upgrade.md` (everything stays `open`; the steps to restrict), `docs/ui.md`, `CHANGELOG.md`
- [ ] 4.5 `docs/spec.md`: the roadmap line and section 6 (one sentence: roles are the ceiling, access per resource); only when the owner approves the wording, and in the pull request that lands the backend
- [ ] 4.6 `docs/spec.md` and the docs check that every `docs/` link and `openspec` reference still resolves (the existing docs test)

## 5. Tester note

The black-box tester writes from `specs/resource-access`, `roles`, `dashboards-api`, `sources-api`, `jobs-api`, `audit-log`, `oidc-login`, `auth-modes` and `widget-export` of this change, not from the implementation. Areas to cover, each as its own file, with `it.fails("BUG: ...")` for a bug found:

1. The IDOR table: every route with an id, three callers (no grant, `view`, `edit`), compared with an unknown id, status, body and headers.
2. Lists and paging with hidden rows, `sourceId` of a hidden source, `dashboardCount`.
3. The combinations of role and grant (viewer with edit, editor with view, group plus user), the owner, admin, the static token and an API token as a principal.
4. A dashboard over a source without `use`: run, export, copy (cut schema), and the routes that need `use`.
5. Jobs: create at `view` and `edit`, revoke a grant and claim, owner's job, admin restamp, the `access_lost` pause and that nothing is queued.
6. Order of checks: invalid body, stale `baseVersion`, malformed id, hidden id, on every write route.
7. The migration from a `0016` store; `RESOURCE_ACCESS_DEFAULT`; the group claim limits and the cookie size.
8. Audit rows (text shapes, no email, no id), the denied counter and the log line, no row for a refusal.
9. Processes: tests stop their services, bind `127.0.0.1`, and check `ps` for an orphan `cli.js serve` under the worktree before reporting.
