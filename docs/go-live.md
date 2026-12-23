# Go-live checklist

The gates between a green repository and running Paneloom in production. **Nothing runs in production until every gate is `done`.** This file is separate from [release-checklist.md](release-checklist.md), which is about opening the repository.

States: `done` (only with evidence in the repository or in a named run), `open: owner` (a decision or an action only the owner can take), `open: operator` (an action on the production platform). A docs test fails when a gate is `done` without a path, job or run named, and when the scripted eval is offered as proof.

## Decisions already taken (2026-11-09)

- Branch protection on `main`: 0 required approvals, "Require branches to be up to date before merging" on, the required checks of [ci-gates.md](ci-gates.md).
- Identity provider in production: Keycloak. The version tested in CI is 26.8.1 ([support.md](support.md)); the gate below is a manual run against the production instance.
- Backups: a daily `pg_dump` to object storage, kept for 14 days, with the `SECRET_KEY` stored separately. `scripts/restore-test.sh` stays the verified procedure ([operations.md](operations.md)).

Not decided, and not decided by this file: the eval pass rate, the model that runs in production, where the backups go in detail, and the platform.

## Gates

| Gate | State | Evidence and who gives it |
| --- | --- | --- |
| Eval pass rate | open: owner | `paneloom-eval run --provider <real> --repeat 5 --out eval-report` with `GENERATE_ATTEMPTS=1` on the model that will run in production: the 13 cases, the pass rate over all runs at or above the number the owner names, and no case below its earlier result (`docs/model.md`). The `report.md` is kept with the release notes. A scripted run (the one in CI) does not count: it proves the pipeline, not a model. Needs the owner's key. |
| CI green on main | open: owner | All required jobs of [ci-gates.md](ci-gates.md) green on the commit to be released, on `main`, within the run for that commit; no job skipped by `scope` for that commit, because the push to `main` runs everything unless the change is documentation only. The owner looks at the run. |
| Branch protection | done | The steps of [ci-gates.md](ci-gates.md) are done and pull request #1240, with a failing test, was blocked by the job `ci-ok`. |
| Restore tested | open: operator | `scripts/restore-test.sh` green in the CI job `restore`, and one manual drill of the documented restore on the real backup tooling and platform, naming the backup used, the date and how long the restore took. |
| Upgrade tested | open: owner | `packages/backend/test/upgrade.integration.test.ts` green in the CI job `integration` on the commit; the changelog says whether the migration is additive; a backup taken before the upgrade. |
| OIDC against the real provider | open: operator | A manual sign-in with the production Keycloak: discovery works, sign-in and sign-out work, a user with each role gets exactly the access of that role, a user without a role is refused, a token expiry ends the session. Written down with date and provider. Keycloak in CI (`oidc-provider`) and the in-process issuer are not this. |
| Secrets scan | open: owner | `bash scripts/scan-secrets.sh` (tree and history) green in the CI job `audit`, the host's secret scanning on when the plan allows, and no `.env` or key in the deployment manifests or the image (`scripts/check-image.sh`, CI job `image`). The production `AUTH_TOKEN`, `SECRET_KEY` and database passwords are not the documented dev values. |
| Image scan | open: owner | The CI job `image` green for the digest that is deployed: Trivy with no unwaived high or critical finding, hadolint, the image checks, the read-only smoke test. Every `.trivyignore` entry has a written reason. The deployed reference is that digest, never a tag. |
| Dependency audit | open: owner | `pnpm audit --audit-level=high` green in the CI job `audit` on the commit. |
| Monitoring | open: operator | `deploy/monitoring/paneloom.rules.yaml` loaded in the production Prometheus with the job label of your scrape config, a test alert seen once, the metrics port (`METRICS_PORT`) not reachable from outside the network, and an alert on the backup job (there is no backup-age series). |
| Hardening settings | open: operator | `METRICS_PORT` private (`METRICS_HOST=127.0.0.1` when the scraper is on the same host; the start-up warning says when it is not loopback); `TRUST_PROXY` set to the real proxies; rate limits and, if wanted, budgets set; `AUTO_MIGRATE` off; migrations run by a Job, init container or one-off task ([deploy/README.md](../deploy/README.md)). |
| Threat model review | open: owner | Reviewed by the owner (`docs/threat-model.md`). |

A gate turns `done` in the pull request that brings the evidence, with the path, job or run named in the row.
