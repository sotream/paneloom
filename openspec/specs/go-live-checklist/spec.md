# go-live-checklist Specification

## Purpose
TBD - created by archiving change production-readiness-ops. Update Purpose after archive.

## Requirements

### Requirement: A go-live checklist

`docs/go-live.md` SHALL list the gates below. Each gate SHALL say what the evidence is, who gives it, and the state (`done`, `open: owner`, `open: operator`). A gate is `done` only with evidence in the repository or in a named run. The file SHALL be linked from `docs/release-checklist.md` and say that nothing runs in production until every gate is `done`.

| Gate | Evidence |
| --- | --- |
| Eval pass rate | `paneloom-eval run --provider <real> --repeat 5 --out eval-report` with `GENERATE_ATTEMPTS=1` on the model that will run in production: the 13 cases, the pass rate over all runs at or above the number the owner names, and no case below its earlier result (`docs/model.md`). The `report.md` is kept with the release notes. A scripted run (the one in CI) does not count. |
| CI green on main | All required jobs (`ci-gates`) green on the commit to be released, on `main`, within the run for that commit; no job skipped by `scope` for that commit, because the push to `main` runs everything unless the change is documentation only. |
| Branch protection | The owner steps of `ci-gates` done and the failing-pull-request check made. |
| Restore tested | `scripts/restore-test.sh` green in CI, and one manual drill on the real backup tooling and platform, recorded with date and duration. |
| Upgrade tested | The upgrade test green on the commit; the changelog says whether the migration is additive; a backup taken before the upgrade. |
| OIDC against the real provider | A manual sign-in with the production identity provider: discovery works, sign-in and sign-out work, a user with each role gets exactly the access of that role, a user without a role is refused, a token expiry ends the session. Written down with date and provider. Keycloak in CI and the in-process issuer are not this. |
| Secrets scan | `bash scripts/scan-secrets.sh` (tree and history) green in the `audit` job, the host's secret scanning on when the plan allows, and no `.env` or key in the deployment manifests or the image (checked by `scripts/check-image.sh`). The production `AUTH_TOKEN`, `SECRET_KEY` and database passwords are not the documented dev values. |
| Image scan | The `image` job green for the digest that is deployed: Trivy with no unwaived high or critical finding, hadolint, the image checks, the read-only smoke test. Every `.trivyignore` entry has a written reason. The deployed reference is that digest, never a tag. |
| Dependency audit | `pnpm audit --audit-level=high` green in the `audit` job. |
| Monitoring | The rules file loaded, a test alert seen once, the metrics port not reachable from outside the network. |
| Hardening settings | `METRICS_PORT` private; `TRUST_PROXY` set to the real proxies; rate limits and, if wanted, budgets set; `AUTO_MIGRATE` off; migrations run by a Job, init container or one-off task. |
| Threat model review | Reviewed by the owner (`docs/threat-model.md`). |

#### Scenario: Gate without evidence

- **WHEN** a gate is marked `done` with no path, job or run named
- **THEN** a docs test fails, as it does for `docs/release-checklist.md`

#### Scenario: Scripted eval offered as proof

- **WHEN** the eval gate cites the scripted provider
- **THEN** the gate stays open, because the scripted provider proves the pipeline and not a model

### Requirement: The checklist does not decide for the owner

The checklist SHALL leave the pass-rate number, the choice of model, the identity provider and the backup schedule to the owner and operator, and SHALL NOT mark any of them `done` on their behalf. It SHALL NOT contain a credential, a real address or a real person's contact details.

#### Scenario: Owner decisions

- **WHEN** the file is first merged
- **THEN** the gates for the eval, the real OIDC run, branch protection, the manual restore drill and the threat model review are `open: owner` or `open: operator`
