# compose-quickstart Specification

## Purpose
TBD - created by archiving change add-hardening-and-docs. Update Purpose after archive.

## Requirements

### Requirement: A complete Compose quick start

`deploy/compose.yaml` SHALL keep every service, variable and hardening setting it has and SHALL add: environment for the `app` service `OLLAMA_HOST` (default `http://ollama:11434`, overridable with `PANELOOM_OLLAMA_HOST`), `OLLAMA_MODEL` (default `llama3.1:8b`, overridable with `PANELOOM_OLLAMA_MODEL`), `SANDBOX_WRITER_URL` and `SANDBOX_READER_URL` naming the sandbox database of the `postgres` service with two different roles; a service `ollama` under the profile `ollama` (image pinned by digest, a named volume for models, no published port); and an init script mounted from `deploy/postgres-init/` that, on a fresh volume, creates the sandbox database, a writer role and a reader role that can only read it. The role passwords SHALL come from variables with dev-only defaults documented next to the database password, and SHALL not be the application's database role. `deploy/README.md` SHALL describe the first run with and without the profile, how to pull a model, and that the defaults are for local use only.

#### Scenario: Valid file

- **WHEN** `docker compose -f deploy/compose.yaml config` and `docker compose -f deploy/compose.yaml --profile ollama config` are run
- **THEN** both succeed, and only the second lists the service `ollama`

#### Scenario: Sandbox roles

- **WHEN** the init script has run on a fresh volume
- **THEN** the sandbox database exists, the writer role can create a schema and a table in it, the reader role can select from that table and cannot create or insert, and neither role can connect to the application database

#### Scenario: Hardening kept

- **WHEN** the file is read
- **THEN** the `app` service still has `read_only`, `cap_drop: [ALL]`, `no-new-privileges`, a non-root `user`, and its image pins and ports are as before

### Requirement: Compose smoke test

`scripts/smoke-compose.sh` SHALL start `deploy/compose.yaml` under the Compose project name `paneloom-smoke` with `--build --wait`, and check: `GET /readyz` is `200`; `GET /` is `200` with `content-security-policy`; `GET /api/v1/session` with the dev token is `200` and without it `401`; a CSV upload of a small file through `POST /api/v1/sources/csv` is `201` and `GET /api/v1/sources/<id>/schema` lists its table; deleting that source is `204`. It SHALL call no model. It SHALL print each check and exit non-zero on the first failure, and on every exit it SHALL run `docker compose -p paneloom-smoke down -v` and nothing else that removes containers, networks, volumes or images. The CI SHALL have a job `compose` that runs the script on `main` and on pull requests that change `deploy/`, `Dockerfile`, `scripts/` or `packages/`.

#### Scenario: Passes on a fresh clone

- **WHEN** `scripts/smoke-compose.sh` is run with Docker available
- **THEN** every check prints `ok` and the exit status is `0`

#### Scenario: Cleans up only its own

- **GIVEN** another Compose project with a volume exists
- **WHEN** the script finishes, passed or failed
- **THEN** the project `paneloom-smoke` has no container, network or volume left and the other project is untouched

#### Scenario: CI job

- **WHEN** `.github/workflows/ci.yaml` is read
- **THEN** the job `compose` exists, runs `scripts/smoke-compose.sh`, and uses no third-party action
