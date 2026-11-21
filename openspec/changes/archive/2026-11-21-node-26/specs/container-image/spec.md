## MODIFIED Requirements

### Requirement: Dockerfile structure

A `Dockerfile` at the repository root SHALL build the production image with a multi-stage build of at least three stages named `deps`, `build` and `runtime`. The `runtime` stage SHALL be based on a distroless Node.js 26 image (`gcr.io/distroless/nodejs26-debian13`), `nonroot` variant. Every `FROM` line SHALL reference its base image by digest (`@sha256:` followed by 64 hex characters). Dependencies SHALL be installed with `pnpm install --frozen-lockfile`, using BuildKit cache mounts (`RUN --mount=type=cache`). The `runtime` stage SHALL contain production dependencies only. A `.dockerignore` SHALL exclude at least `.git`, `node_modules`, `.env`, `.env.*` (but not `.env.example`), `.factory`, `coverage`, `dist` and `deploy`.

#### Scenario: Stages build separately

- **WHEN** `docker build --target deps .`, `docker build --target build .` and `docker build .` are each run
- **THEN** each exits `0`

#### Scenario: Pinned bases

- **WHEN** every `FROM` line of the `Dockerfile` is read
- **THEN** each image reference matches `@sha256:[0-9a-f]{64}` (a reference to an earlier stage is exempt)

#### Scenario: Lockfile is enforced

- **GIVEN** a dependency is added to `packages/backend/package.json` without updating `pnpm-lock.yaml`
- **WHEN** `docker build .` is run
- **THEN** it exits non-zero

#### Scenario: Build context hygiene

- **GIVEN** the repository root contains a file `.env` with the text `env-canary` and a directory `.git`
- **WHEN** the image is built and its filesystem is exported (`docker create` then `docker export`)
- **THEN** the export contains no path named `.env`, no `.git` directory, and no file containing `env-canary`
