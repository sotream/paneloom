## Why

The change `per-resource-access` is merged and not archived, so it cannot be edited. Reading it against the code at `origin/main` and against the questions the owner answered, ten points are wrong, open or missing. This change corrects them before any code of `per-resource-access` is written.

1. **Run now and Test are authorized by the caller, not by the creator.** The living `jobs-api` and `createJobDeps` (`packages/backend/src/jobs/handlers.ts:12`) give the scheduler and the routes `POST /alerts/{id}/run`, `/test` (and the report twins) one shared `loadDashboard` (`findDashboard(api.pool, id)`, no actor). `per-resource-access` says the claim check goes "through `loadDashboard` in `jobs/handlers.ts`", which would then also bind a person's Run now and Test to the creator's live level. The person who presses the button has their own row (`edit` on the dashboard, checked by the route); the creator's level is the scheduler's question only. Test, which sends to recipients, is the one verb that also refuses when the creator would not pass the claim.
2. **The stamp of a job was under-specified.** Which creators the check covers, what a missing role means, when the stamp is refreshed, what an unknown creator kind means, how a paused job is resumed, what the audit entry says and what the paused job looks like through the API were left to the implementer.
3. **Job lists** were said to filter by access; the text did not say that the predicate comes before `LIMIT`, nor what a `view` holder sees.
4. **Migration `0017`** needs the fixture of the store before it (`store-0016-v2.sql`) and its test; the `per-resource-access` task 1.1 names a test but not the fixture, and `upgrade-fixture.test.ts` (`missingFixture`) fails without it.
5. **A stale sentence in a living spec.** `openspec/specs/internal-store` ("The tables of jobs", scenario "The fixture rule") names `store-0014-v2.sql`; the rule is "the newest-1 fixture", which is `store-0015-v2.sql` today and `store-0016-v2.sql` with `0017`.

## What Changes

- `resource-access` (`MODIFIED`, whole requirements): "Jobs are re-authorized at every claim" (the stamp, the restricted-only check, fail closed, resume, the pause, the interface of a paused job, Run now and Test by the caller's row, the scenarios) and "Migration changes nothing that is visible" (the job columns, the fixture and its test).
- `jobs-api` (`MODIFIED`): "Jobs follow the access of their dashboard" (Run now and Test authorized by the caller's row, `409 access_lost` on Test, lists filtered before `LIMIT`, `disabledReason` gains `access_lost`, `docs/api.md`).
- `audit-log` (`ADDED`): "A paused job is recorded", a fixed sentence.
- `internal-store` (`MODIFIED`): "The tables of jobs", the fixture rule stated generically.
- Decisions, as the owner gave them: (1) `jobs.created_by_role` nullable, NULL for a person counts as below `editor`, `created_by_groups` defaults `{}`, a token or static creator ignores `created_by_role`; (2) the claim check applies on restricted dashboards only (a demoted-token test restricts the dashboard first); (3) `created_by_groups` and `created_by_role` are written at creation and by an admin `PATCH` only; (4) resuming a paused job with `PATCH` `enabled: true` is allowed, the next claim re-pauses it when the creator is still unauthorized, an admin `PATCH` restamps and so makes it stick; (5) the pause audit text is a fixed sentence; (6) a grant changed between the claim and the fire is not rechecked, stated; (7) job lists filter before `LIMIT`; a `view` holder sees an empty job list; (8) a NULL or `job` creator kind on a restricted dashboard pauses.
- No code in this change. No route is added: there is no route that changes an API token's role, and a test demotes a token with SQL on `api_tokens`.

## Capabilities

### Modified Capabilities

- `resource-access` (from `per-resource-access`, not yet archived): the two requirements named above, each whole.
- `jobs-api` (from `per-resource-access`, not yet archived): the requirement named above, whole.
- `audit-log`: one `ADDED` requirement, beside the one of `per-resource-access`.
- `internal-store` (living): "The tables of jobs", whole.

Citations checked at `origin/main` (a153768): `jobActor` is `packages/backend/src/jobs/run-widget.ts:11` (`id: "job:<id>"`, role `viewer`); `recordManualRun` is `packages/backend/src/api/jobs.ts:260`; the `disabled_reason` check `^[a-z_]{1,40}$` is `packages/backend/migrations/0016_alerts_reports.sql:32`; `readAlert` loads the dashboard through its `deps.loadDashboard`; the `/run` and `/test` routes of alerts and reports go through `findJob` (no dashboard check) and `jobDeps`. Today `findDashboard(db, id)` has no actor and no `need`: the form in this change is the one `per-resource-access` task 1.4 introduces.
