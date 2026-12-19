# compose-quickstart Specification

## Purpose
TBD - created by archiving change add-hardening-and-docs. Update Purpose after archive.

## Requirements

### Requirement: A complete Compose quick start

`deploy/compose.yaml` SHALL keep every service, variable and hardening setting it has and SHALL add: environment for the `app` service `OLLAMA_HOST` (default `http://ollama:11434`, overridable with `PANELOOM_OLLAMA_HOST`), `OLLAMA_MODEL` (default `llama3.1:8b`, overridable with `PANELOOM_OLLAMA_MODEL`), `SANDBOX_WRITER_URL` and `SANDBOX_READER_URL` naming the sandbox database of the `postgres` service with two different roles; a service `ollama` under the profile `ollama` (image pinned by digest, a named volume for models, no published port); and an init script mounted from `deploy/postgres-init/` that, on a fresh volume, creates the sandbox database, a writer role and a reader role that can only read it. The role passwords SHALL come from the required variables `PANELOOM_SANDBOX_WRITER_PASSWORD` and `PANELOOM_SANDBOX_READER_PASSWORD`, with no default, and SHALL not be the application's database role. `deploy/README.md` SHALL describe the first run with and without the profile, how to pull a model, and how to generate the passwords.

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

`scripts/smoke-compose.sh` SHALL start `deploy/compose.yaml` under the Compose project name `paneloom-smoke` with `--build --wait`, and check: `GET /readyz` is `200`; `GET /` is `200` with `content-security-policy`; `GET /api/v1/session` with the token is `200` and without it `401`; the same request with a foreign `Host` and the token is `421` while `GET /readyz` with that `Host` is `200`; a CSV upload of a small file through `POST /api/v1/sources/csv` is `201` and `GET /api/v1/sources/<id>/schema` lists its table; deleting that source is `204`. The token and the key SHALL be generated for the run (`openssl rand -hex 32`), unless given in the environment, and never printed. It SHALL call no model. It SHALL print each check and exit non-zero on the first failure, and on every exit it SHALL run `docker compose -p paneloom-smoke down -v` and nothing else that removes containers, networks, volumes or images. The CI SHALL have a job `compose` that runs the script on `main` and on pull requests that change `deploy/`, `Dockerfile`, `scripts/` or `packages/`.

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

### Requirement: The quick start generates its secrets once

The quick start in `README.md` and `docs/install.md` SHALL create `deploy/.env` with a new `PANELOOM_AUTH_TOKEN` and `PANELOOM_SECRET_KEY` (`openssl rand -hex 32` each) in one line, only when the file does not exist, so that a second run does not replace the key that encrypts stored credentials. `deploy/README.md` SHALL say that both variables are required, that the service refuses placeholder values, that `PANELOOM_PUBLIC_URL` is needed when the app is reached by another name than `127.0.0.1` or `localhost`, and how to read the token to sign in.

#### Scenario: Second run keeps the key

- **GIVEN** `deploy/.env` exists
- **WHEN** the quick start line is run again
- **THEN** the file is unchanged

### Requirement: The quick start generates the passwords once

The quick start line in `README.md`, `docs/install.md`, `docs/deploy-guide.md` and `deploy/README.md` SHALL write the token, the key and the three passwords to `deploy/.env` once, only when the file does not exist (`openssl rand -hex 16` for a password). The docs SHALL say that an older install keeps its old passwords in the volume: put them in `deploy/.env`, or use `ALTER ROLE`. This replaces the dev-only defaults of "A complete Compose quick start".

#### Scenario: Second run keeps the file

- **GIVEN** `deploy/.env` exists
- **WHEN** the line is run again
- **THEN** the file is unchanged

#### Scenario: An old install

- **WHEN** `deploy/README.md` is read
- **THEN** it names the three variables and both ways to continue
