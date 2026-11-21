## MODIFIED Requirements

### Requirement: Runtime image contents

The runtime image SHALL contain the compiled backend at `/app/dist/` with entry point `/app/dist/cli.js`, the SQL migrations at `/app/migrations/`, and production dependencies at `/app/node_modules/`. It SHALL NOT contain a shell, a package manager, `curl`, `wget`, or development dependencies. All files under `/app` SHALL be readable by every user, so the image also runs under an arbitrary non-root UID.

#### Scenario: No shell or tools

- **WHEN** the exported filesystem is searched
- **THEN** none of `/bin/sh`, `/bin/bash`, `/usr/bin/sh`, `/usr/bin/apt`, `/usr/bin/apt-get`, `/usr/bin/dpkg`, `/usr/bin/curl`, `/usr/bin/wget`, `/sbin/apk`, `/usr/local/bin/npm`, `/usr/local/bin/pnpm` exists

#### Scenario: Shell cannot be started

- **WHEN** `docker run --rm --entrypoint /bin/sh IMAGE -c true` is run
- **THEN** it exits non-zero without running a shell

#### Scenario: Production dependencies only

- **WHEN** the directories under `/app/node_modules/` are listed (including `.pnpm`)
- **THEN** none is named `typescript`, `vitest`, `eslint`, `prettier`, `vite` or `@types`

#### Scenario: Required files

- **WHEN** the exported filesystem is inspected
- **THEN** `/app/dist/cli.js` exists and `/app/migrations/0001_baseline.sql` exists

#### Scenario: Size

- **WHEN** `docker image inspect --format '{{.Size}}' IMAGE` is run for each of `linux/amd64` and `linux/arm64`
- **THEN** each value is at most `350000000`
