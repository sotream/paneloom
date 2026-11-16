## Decisions

- **Check names are the job ids.** No job in `ci.yaml` sets `name:`, so GitHub shows the id: `scope`, `check`, `integration`, `data`, `oidc-provider`, `evals`, `audit`, `image`, `manifests`, `compose`. A name appears in the branch protection picker only after the job has run in the repository, so the owner sets the list after the first green run.
- **Skipped counts as passed, so `scope` must be required too.** A job skipped by its `if:` passes a required check. When `scope` fails, every job that `needs` it is skipped, and the pull request would look green. So `scope` is on the list.
- **`integration` already exists; what was missing is making it mandatory.** The job runs `pnpm test:integration` (the backend integration tests) against a digest-pinned PostgreSQL service. It is skipped on a pull request that touches no server code, which is right for cost and counts as a pass. The root `pnpm test:integration` runs the backend only; `data` and `evals` have their own jobs, so the required list holds all three. One gap is fixed: `deploy/postgres-init/` is not in the `server` paths, so a change to the init script skips the test that reads it.
- **Branch protection cannot guard pushes that already happened.** After a merge the run on `main` is the proof. The go-live gate "CI green on main" is the owner looking at that run for the commit to be released.
- **Restore into a new database.** `pg_restore --clean --if-exists` onto a live database drops objects first. The procedure restores into an empty database and switches `DATABASE_URL` only after the checks pass. The `--clean` form in `docs/operations.md` is kept only for a target that is already empty or lost.
- **What a restore needs besides the dump.** The same `SECRET_KEY`: credentials in `sources` are encrypted with it, and with another key they cannot be read (the service still starts). The roles of the CSV sandbox: a dump of one database has no roles; with Compose they come from `deploy/postgres-init/01-sandbox.sh`, elsewhere from `pg_dumpall --globals-only` or by hand. The sandbox database `paneloom_sandbox`, if CSV datasets matter. The restore test checks the store and the key; for the sandbox it only checks that the roles exist.
- **Upgrade test uses a dump, not the previous image.** There is no release to pull. A dump is a frozen, reviewable file with the schema of the previous version and rows the previous code wrote. Replaying the current migration files would test them against themselves. A fixture is made once per generation (a new migration or a new dashboard version) with the previous code, and its provenance (commit, command) is written next to it.
- **The upgrade test checks what `docs/upgrade.md` promises.** After `migrate`, the old migrations keep their checksums and the new ones are applied. A version 1 dashboard reads as version 2 (`migrateDashboard` 1 to 2, called by `readDocument`). The stored row is not rewritten. A save writes version 2 and keeps version 1; a revert to version 1 writes a new version 2. The test in `api.integration.test.ts` covers the dashboard step on rows the test writes itself; this one covers rows written by the previous version, with its schema.
- **Alerts use only series that exist.** They are the ones `packages/backend/src/metrics.ts` renders (see the monitoring spec). There is no metric for readiness or for backup age: readiness stays with the orchestrator probes (`/readyz`), backup age with the backup job. A dead process shows as `up == 0` of the scrape. Thresholds are starting values that the operator tunes, and the file says so.
- **Counters restart with the process.** Rules use `rate` and `increase`, which handle a reset, and sum over replicas (each replica is its own series).
- **Runbook without Grafana.** Each alert has a first command: `curl` on the metrics port, `paneloom healthcheck readyz`, `psql` on the store, `kubectl logs` or `docker compose logs` with `jq` on the JSON lines, and `GET /api/v1/runs` for the audit trail.
- **The eval gate is a number the owner sets.** `docs/model.md` asks for a measured before and after (at least 5 repeats, no drop in any case) for a prompt change. For go-live the spec proposes: the 13 cases, `--repeat 5`, `GENERATE_ATTEMPTS=1`, on the model that will run in production, and a pass rate the owner names. The run needs the owner's key.

## Owner steps in GitHub settings (document only)

Done by the owner in the browser, after the first green CI run. No agent does them. The menu wording follows the current GitHub UI and may differ a little; a private repository needs a plan that includes branch protection.

1. Repository, Settings, Branches (or Rules, Rulesets): add a rule for the branch `main`.
2. Turn on "Require a pull request before merging". Pick the number of approvals (with one maintainer, 0 is a choice; write it down).
3. Turn on "Require status checks to pass before merging" and add: `scope`, `check`, `audit`, `integration`, `data`, `oidc-provider`, `evals`, `image`, `manifests`, `compose`, and `restore` once it exists. Skipped jobs pass, so all of them can be listed.
4. Decide on "Require branches to be up to date before merging". On is safer and costs a rerun after each merge; off is cheaper and can let two changes that pass alone fail together. Recommendation: on.
5. Turn on "Do not allow bypassing the above settings", so the owner's own account is held to the list, and block force pushes and deletion of `main`.
6. Settings, General, Pull Requests: allow squash merging only (the project rule).
7. Settings, Code security: turn on Dependabot alerts, secret scanning and push protection when the plan has them.
8. Check: open a pull request that breaks a test on purpose, confirm the merge button is blocked, close it unmerged.

## Open questions

- Owner: number of approvals, and "up to date" on or off.
- Owner: the eval pass rate for go-live and the model it is measured on (needs a key only the owner can use).
- Owner: which identity provider runs in production. Only Keycloak 26.8.1 and the in-process issuer are tested (`docs/support.md`), so the checklist needs a manual run against the real one.
- Owner: where backups go and how often. This change only proves that a restore works.
- Owner: does the GitHub plan allow branch protection on a private repository, or does it wait until the repository is opened?
