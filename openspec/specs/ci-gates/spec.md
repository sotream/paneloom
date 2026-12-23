# ci-gates Specification

## Purpose
TBD - created by archiving change production-readiness-ops. Update Purpose after archive.

## Requirements

### Requirement: A required-checks list

The repository SHALL document the CI jobs that must pass before a pull request is merged to `main`. The names are the job ids of `.github/workflows/ci.yaml`. A docs test SHALL fail when a job id in the workflow is missing from the list or the list names a job the workflow does not have. The one check that branch protection requires SHALL be `ci-ok`.

#### Scenario: A job is added

- **WHEN** a job is added to `ci.yaml` and not to the documented list
- **THEN** the docs test fails and names the job

#### Scenario: A job is renamed

- **WHEN** a job id changes
- **THEN** the docs test fails until the list says the new id, and the protection rule needs no change, because it waits for `ci-ok` only

### Requirement: Owner steps for branch protection

The documentation SHALL give the owner the exact steps to protect `main` in the GitHub settings (pull request required, `ci-ok` as the only required check, up-to-date policy, no bypass, no force push, squash merge only, a check with a failing pull request). The change SHALL NOT change any repository setting, and the release checklist SHALL keep "Branch protection on" as `open: owner` until the owner says it is done.

#### Scenario: Nothing is changed by the project

- **WHEN** the change is applied
- **THEN** no workflow, script or test calls the GitHub settings API

### Requirement: Integration tests are a required job

The job `integration` SHALL be required through `ci-ok`. It SHALL run `pnpm test:integration` against the digest-pinned PostgreSQL service of the workflow. A pull request that touches no server code MAY skip it, because `ci-ok` accepts a skipped job. The `server` paths of `scope` SHALL include `deploy/postgres-init/`.

#### Scenario: Init script changes

- **WHEN** a pull request changes only a file in `deploy/postgres-init/`
- **THEN** `scope` sets `server` to `true` and `integration` runs

#### Scenario: Frontend only

- **WHEN** a pull request changes only files under `packages/frontend/`
- **THEN** `integration` is skipped and `ci-ok` passes when the other jobs pass

#### Scenario: Scope fails

- **WHEN** the job `scope` fails
- **THEN** the dependent jobs are skipped and `ci-ok` is red, so the merge is blocked

### Requirement: CI on main is looked at

The go-live checklist SHALL require a run of all required jobs on the commit to be released, on `main`, not only on its pull request.

#### Scenario: Push to main

- **WHEN** a commit reaches `main` with a change to code
- **THEN** every job runs (as today) and its result is the evidence for the gate

### Requirement: One check stands for the whole run

The workflow SHALL have a job `ci-ok` that waits for every other job of the workflow, runs whatever their results are, and fails when any of them failed or was cancelled. A skipped job SHALL NOT fail it. A test SHALL fail when a job of the workflow is not among the jobs `ci-ok` waits for.

#### Scenario: One part of a split job fails

- **WHEN** `integration (3)` fails and every other job passes
- **THEN** `ci-ok` is red

#### Scenario: Documentation only

- **WHEN** a pull request changes only documentation, and `scope` skips the heavy jobs
- **THEN** `ci-ok` reports and is green

#### Scenario: A new job is forgotten

- **WHEN** a job is added to `ci.yaml` and not to the `needs` of `ci-ok`
- **THEN** a test fails
