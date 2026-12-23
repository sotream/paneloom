# Contributing

Thank you for helping. Please read this page and the [code of conduct](CODE_OF_CONDUCT.md) first.

## Set up

You need Node.js 26 and pnpm 12.

```
pnpm install
pnpm check
```

`pnpm check` runs lint, typecheck and the unit tests of every package. It needs no Docker, PostgreSQL, Ollama or
network, but `jq` must be installed (the tests of `scripts/check-ecs.sh` use it). Integration tests need a PostgreSQL 16 or newer and its URL:

```
TEST_DATABASE_URL=postgres://... pnpm test:integration
pnpm --filter @paneloom/data test:integration
pnpm --filter @paneloom/evals test:integration
```

The last two start their own PostgreSQL container and need Docker. The MySQL and MariaDB tests of `@paneloom/data` and of the backend
read the root account of a server from `MYSQL_TEST_URL` (MySQL 8.4) and `MARIADB_TEST_URL` (MariaDB 11.8 or 10.11), a `mysql://` URL with
database `mysql`; start the servers from `packages/data/test/images/compose.yaml` (`docker compose -f ... up -d --wait`). A suite whose variable is
unset is skipped, except when `CI` is set: there `pnpm --filter @paneloom/data test:integration` starts all three servers itself and a missing one
fails the run. The image and Compose checks are shell scripts that
need Docker too: `scripts/check-image.sh IMAGE`, `scripts/smoke-image.sh IMAGE`, `scripts/test-smoke-image.sh IMAGE`
and `scripts/smoke-compose.sh`. The acceptance tests written from the specs live in these places like all other tests.

Use a throwaway database; the tests create and drop objects. The container image and the Compose quick start are
described in [`deploy/README.md`](deploy/README.md).

## How changes are made

- Read [`docs/spec.md`](docs/spec.md). It is the source of truth. If code and spec disagree, say so in an issue.
- Any change of behaviour starts with an OpenSpec change under `openspec/changes/` (proposal, design, tasks and
  specs with scenarios). A maintainer reads and approves it before the code is written. Fixes that make the code do
  what an approved spec already says, and documentation fixes, do not need one.
- Pull requests go to `main` and are squash merged. Keep one commit per task, with a short message that says what
  changed. Do not add `Co-Authored-By` or "Generated with" lines to commits or pull request text.
- Add tests for what you change. Scenarios in the specs are the checklist.
- Update the documentation that your change makes wrong, and `CHANGELOG.md` for anything a user would notice.

## What CI runs

Every run does `check` (lint, types, tests, build, evals) and `audit` (dependency audit, secrets scan). The job `scope` decides the rest from the changed files, because each job pays its own minutes. On a pull request: `integration`, `data`, `oidc-provider` and `evals` run when the server packages (`backend`, `catalog`, `data`, `model`, `evals`), `scripts/` or the manifests and lockfile change; `image` when the Dockerfile, `deploy/`, `scripts/` or the manifests and lockfile change; `compose` for either of those; `manifests` when `deploy/` or `scripts/` change. A change to `ci.yaml` or the lockfile runs everything. On `main` everything runs unless the change is only documentation (`docs/`, `openspec/`, Markdown, `AUTHORS`, licence files), so the image is always built and scanned for code that reaches `main`. A newer push to a branch cancels its older run; a run on `main` is never cancelled. `restore` (the backup restore test) runs with the server jobs. `ci-ok` runs last and is the one check a merge needs: it is red when any job failed or was cancelled. The jobs are listed in [`docs/ci-gates.md`](docs/ci-gates.md); a test keeps that list equal to `ci.yaml`.

**Every change of shape needs a new fixture generation.** A new file in `packages/backend/migrations`, or a new `DASHBOARD_VERSION`, comes with a dump of the store as the code before the change wrote it, in `packages/backend/test/fixtures/upgrade/` (its README says how it is made). The upgrade test restores it and opens it with the current build, and `upgrade-fixture.test.ts` fails until the new generation exists.

## Rules that hold everywhere

- **Read-only toward data.** Paneloom never writes to a user's data source. Do not add a write path, in any adapter.
- **No telemetry.** Nothing is sent anywhere that the user did not configure.
- **Self-hosted assets.** Fonts and assets are part of the build. No CDN, no external script or stylesheet.
- **Exact dependency pins.** Versions in `package.json` are exact, and a new dependency needs a reason in the pull
  request. The lockfile must pass `pnpm audit --audit-level=high`.
- **No secrets.** Do not commit real credentials, tokens or connection URLs. Use the documented dev values. Never
  read or print `.env` files in tests or scripts. `scripts/scan-secrets.sh` checks the tree and the history.
- **Container.** The image stays non-root, compatible with a read-only filesystem and pinned by digest.
- **Model output is data.** Everything the model returns is validated before it is shown and is never evaluated.

## Reporting problems

Bugs and ideas go in issues, using the forms. Vulnerabilities go through the private channel in
[`SECURITY.md`](SECURITY.md), never in a public issue.
