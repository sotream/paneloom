## Why

Groups 1 to 4 and 6 of `docs/spec.md` (section 9) are merged: there is a container, a catalog, a data layer, a model layer, an HTTP API and an app. Group 7 is hardening and docs. What is missing for someone who is not the author to run, trust, extend and contribute to Paneloom: a written threat model that points at the tests that enforce it, a `docker compose up` that really gives a working app (today it has no model, no CSV sandbox and nothing proves it works), a README and guides that match the product, community files, a changelog, and a release checklist that says what is done and what waits for the owner.

Everything here is decided by the repository alone. Nothing here waits for the designer, and nothing makes a choice that belongs to the owner (licence, designer credit text, repository visibility): those stay open and the checklist names them.

## What Changes

- `docs/threat-model.md`: assets, trust boundaries, threats and the control and test behind each; a test keeps its references true.
- The Compose quick start becomes complete: an optional `ollama` service (profile), the CSV sandbox database with its two roles, a documented first run; `scripts/smoke-compose.sh` starts it in a project of its own, signs in, checks `/`, the API and the probes, and removes only what it created; a CI job `compose` runs it.
- README rewritten for the product as it is; guides `docs/install.md`, `docs/security.md`, `docs/operations.md`, `docs/upgrade.md`, `docs/extending.md`; `docs/README.md` indexes every document; `CHANGELOG.md`.
- `SECURITY.md`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, issue and pull request templates.
- `docs/release-checklist.md` with the state of each item of spec section 11, and `scripts/scan-secrets.sh` (a scan of tracked files and history for credential shapes, no third-party tool), run in CI.
- A test in `packages/backend` that checks the documents (links resolve, every variable and every route is documented, no secret shapes, the designer's contacts are absent).

## Capabilities

### New Capabilities

- `threat-model`: the document and its checks.
- `compose-quickstart`: the complete quick start, its smoke test and CI job.
- `project-docs`: README, guides, index, changelog and their checks.
- `community-files`: security policy, contributing, conduct, templates.
- `release-readiness`: checklist, secrets scan.

### Modified Capabilities

None of the earlier specs is edited. `compose-quickstart` extends `deploy/compose.yaml` of group 1 (adds services and variables, removes none).

## Impact

- `docs/`, root files, `.github/` (templates, one CI job), `deploy/compose.yaml` and `deploy/postgres-init/`, `scripts/`.
- `packages/backend/test/docs.test.ts` (new). No change to any runtime code or API.

## Out of scope

- Licence, designer credit, repository visibility, branch protection: owner decisions (D4 and section 11); the checklist lists them as open.
- OIDC, roles, API tokens, rate limits, query budgets, model token budgets, metrics and tracing: they change the product and need their own OpenSpec changes (see `design.md`, open question 1).
- Signed images and SBOM publishing, a docs site (D7), the published embedding package of the canvas.
- A real browser test suite (a browser binary is not part of CI).
