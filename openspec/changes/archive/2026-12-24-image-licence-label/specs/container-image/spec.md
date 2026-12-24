## MODIFIED Requirements

### Requirement: Image configuration

The image SHALL declare `User` `65532:65532`, `ExposedPorts` `8080/tcp`, `StopSignal` `SIGTERM`, `WorkingDir` `/app`, `Entrypoint` `["/nodejs/bin/node", "/app/dist/cli.js"]` and `Cmd` `["serve"]`, both in exec form (no `/bin/sh -c`), and a `Healthcheck` whose `Test` is `["CMD", "/nodejs/bin/node", "/app/dist/cli.js", "healthcheck"]` (exec form, not `CMD-SHELL`). It SHALL accept the build arguments `VERSION` (default `0.0.0-dev`), `REVISION` (default `unknown`) and `CREATED` (default `1970-01-01T00:00:00Z`) and set these OCI labels: `org.opencontainers.image.title` `Paneloom`, `.description` (non-empty), `.source` `https://github.com/sotream/paneloom`, `.version` = `VERSION`, `.revision` = `REVISION`, `.created` = `CREATED`, `.licenses` `Apache-2.0`, `.base.name` (the reference of the runtime base image, name and tag; its digest is in the provenance).

#### Scenario: Inspect

- **WHEN** `docker image inspect IMAGE` is run
- **THEN** `Config.User` is `65532:65532`, `Config.ExposedPorts` is `{"8080/tcp":{}}`, `Config.StopSignal` is `SIGTERM`, `Config.Entrypoint` and `Config.Cmd` equal the arrays above, and `Config.Healthcheck.Test` begins with `CMD` (not `CMD-SHELL`)

#### Scenario: Labels from build args

- **GIVEN** the image is built with `--build-arg VERSION=1.2.3 --build-arg REVISION=abc1234 --build-arg CREATED=2026-10-27T12:00:00Z`
- **WHEN** `Config.Labels` is read
- **THEN** `org.opencontainers.image.version` is `1.2.3`, `.revision` is `abc1234`, `.created` is `2026-10-27T12:00:00Z`, and `.title`, `.description`, `.source`, `.licenses`, `.base.name` are present

#### Scenario: Default labels

- **WHEN** the image is built without build arguments
- **THEN** `org.opencontainers.image.version` is `0.0.0-dev`
