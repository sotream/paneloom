Spec only: this change edits no code and no doc. It amends `per-resource-access` (merged, not archived, not edited in place); whoever implements that change follows its tasks as corrected by the notes below. Mapping to the tasks of `per-resource-access`: **1.1** (migration, group 1 here), **1.9** (jobs, groups 2 and 3 here), **4.1** (`docs/api.md`, group 4 here), and, by consequence, **1.3** (one live-level function shared by the claim and Test), **1.5** (job lists), **1.10** and the tester note, area 5 (group 5 here). The others are not affected.

Dependency order: `1`, `2`, `3` are inside the backend pull request(s) of `per-resource-access` group 1; `4` with the pull request that lands the routes; `5` after `3`; `6` is spec-only and lands with this change.

## 1. Migration and fixture (amends `per-resource-access` 1.1; mandatory in group 1)

- [x] 1.1 `0017_resource_access.sql` adds to `jobs`: `created_by_groups text[] NOT NULL DEFAULT '{}'` and `created_by_role text` (nullable, no default, no check beyond what the role column elsewhere uses). Test: a job that existed before the migration has `{}` and NULL
- [x] 1.2 Fixture `packages/backend/test/fixtures/upgrade/store-0016-v2.sql`: a pure `pg_dump` (same options and clean-up as the other fixtures) of the store at migrations up to `0016_alerts_reports`, dashboards at version 2, test values only; no row written through the API. `upgrade-fixture.test.ts` (`missingFixture`, needs a fixture ending at the newest migration minus one) fails without it
- [x] 1.3 `packages/backend/test/fixtures/upgrade/README.md`: a paragraph "Generation `0016-v2`" (commit it was made from, the commands, "restored by `upgrade-0016.integration.test.ts`"); the README test checks that every fixture file is named in it
- [x] 1.4 `packages/backend/test/upgrade-0016.integration.test.ts`: restores the fixture, inserts the rows the dump lacks (a job with a creator, a dashboard whose first version has an actor for the `owner_id` backfill, a job with a NULL creator), migrates, asserts every dashboard and source `open`, the backfill, `created_by_groups = '{}'` and `created_by_role IS NULL` on the inserted jobs, and the "An upgrade" scenario's lists

## 2. The claim check (amends `per-resource-access` 1.9)

- [x] 2.1 One function for the creator's live level (role ceiling by creator kind, access level), in `jobs/lease.ts` or `api/grants.ts`, used by the claim and by Test; creator kinds: `static` admin; `token` the current `api_tokens.role` (with the revoked and expired checks), `created_by_role` ignored; `user` `created_by_role` with NULL as below `editor`; NULL kind and `job` fail closed
- [x] 2.2 Applies only when the dashboard is `restricted`; an open dashboard runs as today
- [x] 2.3 Pause: `enabled = false`, `disabled_reason = 'access_lost'`, `next_run_at`, state, counters and `last_*` untouched, one `job` audit entry with the fixed text (group 4); no query, no queued message
- [x] 2.4 `created_by_groups` and `created_by_role` are written at creation and by an admin `PATCH` only; no other `PATCH` path touches them (a test: a non-admin `PATCH` leaves both as they were)
- [x] 2.5 Resume: `PATCH` `enabled: true` is allowed for a caller with `edit` and checks nothing about the creator; the next claim re-pauses; an admin `PATCH` restamps the creator, groups and role
- [x] 2.6 Not rechecked between the claim and the fire (a comment at the claim and the sentence in `docs/security.md`)
- [x] 2.7 No route changes a token's role and none is added; tests demote through SQL on `api_tokens`, and restrict the dashboard before the claim

## 3. Run now, Test and lists (amends `per-resource-access` 1.9, 1.5)

- [x] 3.1 The `/run` and `/test` routes of alerts and reports call `findDashboard(deps.pool, dashboardId, { actor: req.actor, need: "edit" })` after `findJob` and hand the `Authorized` row to `readAlert` and `readReport`; they stop using the `loadDashboard` of `createJobDeps` (`jobs/handlers.ts`), which stays the scheduler's claim-checked loader. Run now keeps `jobActor(jobId)`; its result goes to the caller; `recordManualRun` is the only write
- [x] 3.2 `POST .../test`: `409 access_lost`, fixed sentence "The creator of this job no longer has access to its dashboard.", decided before any query, nothing sent, no `notify` entry
- [x] 3.3 `GET /alerts` and `GET /reports` (and a job's `runs`): the visibility predicate (`edit`) in the `SELECT` before `ORDER BY ... LIMIT/OFFSET`; `next` and counts do not leak; a `view` holder sees `{ alerts: [], next: null }` for a visible dashboard
- [x] 3.4 The job view: `access_lost` in `disabledReason`, `createdBy` `{ kind, label }` only, no groups, no role

## 4. Audit and docs (amends `per-resource-access` 4.1)

- [x] 4.1 `audit-log`: the entry `Paused job <kind>: access_lost` (kind `job`), no group, email or principal id
- [x] 4.2 `docs/api.md`: `access_lost` in the `disabledReason` list of jobs (line "A job answers ..."), the `409 access_lost` of Test, the empty list for a `view` holder
- [x] 4.3 `docs/security.md` (with `per-resource-access` 4.2): the claim-time check, "restricted dashboards only", the gap between claim and fire, the demotion gap for a person

## 5. Tests (amends `per-resource-access` 1.9 and 1.10; the tester note, area 5)

- [x] 5.1 Reproducing tests of group 2, one per scenario of the corrected requirement "Jobs are re-authorized at every claim", in the pull request that lands the claim check
- [x] 5.2 Run now and Test by the caller's row, `409 access_lost`, no audit of a send, no query on refusal
- [x] 5.3 Lists: the page-size test with hidden rows, and the `view` holder with an empty job list for a visible dashboard (required)
- [x] 5.4 Tester note, area 5 of `per-resource-access`: add the restricted-only rule (a demoted-token test restricts the dashboard first), NULL role, unknown creator kind, resume and admin restamp, Run now versus Test with a creator who lost access

## 6. Living spec

- [x] 6.1 `internal-store` "The tables of jobs": the fixture rule is the newest-1 rule, no file name (the delta of this change). Not stated there and left alone: the requirement still says migration `0015_alerts_reports.sql` while the file is `0016_alerts_reports.sql` (the text hedges with "the next free number when it is written")

## Open questions

1. Test refuses before any query (this change) or after the read? Recommended: before, so a refused test costs the source nothing and shows no data to a caller who could not already see it through Run now. The text says before.
2. Should Run now also refuse when the creator lost access? Recommended: no (the caller has their own `edit`, the result goes only to them, nothing is sent), as the owner decided.
3. The audit entry's actor for the pause: the scheduler's service actor (as `job` entries already have). Recommended; no creator detail goes in the entry.
