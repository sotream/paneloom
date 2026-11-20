## MODIFIED Requirements

### Requirement: Workspace layout

The repository root SHALL be a pnpm workspace: `pnpm-workspace.yaml` lists `packages/*`, the root `package.json` is `private`, has `packageManager` set to an exact `pnpm@<major>.<minor>.<patch>` (optionally with a hash suffix), `engines.node` equal to `>=26`, and `.nvmrc` contains `26`. `pnpm-lock.yaml` SHALL be committed. Exactly these directories SHALL exist under `packages/`: `catalog`, `design-system`, `backend`, `frontend`, `evals`. Each SHALL have a `package.json` with `name` `@paneloom/<directory>`, `"private": true` and `"type": "module"`.

#### Scenario: Packages

- **WHEN** `pnpm -r list --depth -1 --json` is run in a fresh clone after install
- **THEN** the workspace packages are exactly `@paneloom/catalog`, `@paneloom/design-system`, `@paneloom/backend`, `@paneloom/frontend`, `@paneloom/evals` (plus the root)

#### Scenario: Reproducible install

- **WHEN** `pnpm install --frozen-lockfile` is run in a fresh clone
- **THEN** it exits `0`

#### Scenario: Lockfile drift is rejected

- **GIVEN** a dependency is added to `packages/backend/package.json` without updating the lockfile
- **WHEN** `pnpm install --frozen-lockfile` is run
- **THEN** it exits non-zero
