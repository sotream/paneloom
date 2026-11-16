# ci-gates Specification

## Purpose
TBD - created by archiving change production-readiness-ops. Update Purpose after archive.

## Requirements

### Requirement: A required-checks list

The repository SHALL document the CI jobs that must pass before a pull request is merged to `main`. The names are the job ids of `.github/workflows/ci.yaml`: `scope`, `check`, `audit`, `integration`, `data`, `oidc-provider`, `evals`, `image`, `manifests`, `compose`, and `restore` once it exists. A docs test SHALL fail when a job id in the workflow is missing from the list or the list names a job the workflow does not have.

#### Scenario: A job is added

- **WHEN** a job is added to `ci.yaml` and not to the documented list
- **THEN** the docs test fails and names the job

#### Scenario: A job is renamed

- **WHEN** a job id changes
- **THEN** the docs test fails until the list says the new id, so a protection rule cannot keep waiting for a name that no longer reports

### Requirement: Owner steps for branch protection

The documentation SHALL give the owner the exact steps to protect `main` in the GitHub settings (pull request required, the required checks above, up-to-date policy, no bypass, no force push, squash merge only, a check with a failing pull request). The change SHALL NOT change any repository setting, and the release checklist SHALL keep "Branch protection on" as `open: owner` until the owner says it is done.

#### Scenario: Nothing is changed by the project

- **WHEN** the change is applied
- **THEN** no workflow, script or test calls the GitHub settings API

### Requirement: Integration tests are a required job

The job `integration` SHALL be on the required list. It SHALL run `pnpm test:integration` against the digest-pinned PostgreSQL service of the workflow. A pull request that touches no server code MAY skip it, because a skipped job passes; `scope` SHALL therefore also be required, so that a failed `scope` cannot make its dependent jobs look passed. The `server` paths of `scope` SHALL include `deploy/postgres-init/`.

#### Scenario: Init script changes

- **WHEN** a pull request changes only a file in `deploy/postgres-init/`
- **THEN** `scope` sets `server` to `true` and `integration` runs

#### Scenario: Frontend only

- **WHEN** a pull request changes only files under `packages/frontend/`
- **THEN** `integration` is skipped and the required check passes

#### Scenario: Scope fails

- **WHEN** the job `scope` fails
- **THEN** the dependent jobs are skipped and the required check `scope` is red, so the merge is blocked

### Requirement: CI on main is looked at

The go-live checklist SHALL require a run of all required jobs on the commit to be released, on `main`, not only on its pull request.

#### Scenario: Push to main

- **WHEN** a commit reaches `main` with a change to code
- **THEN** every job runs (as today) and its result is the evidence for the gate
