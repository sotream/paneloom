## MODIFIED Requirements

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

## ADDED Requirements

### Requirement: The quick start generates its secrets once

The quick start in `README.md` and `docs/install.md` SHALL create `deploy/.env` with a new `PANELOOM_AUTH_TOKEN` and `PANELOOM_SECRET_KEY` (`openssl rand -hex 32` each) in one line, only when the file does not exist, so that a second run does not replace the key that encrypts stored credentials. `deploy/README.md` SHALL say that both variables are required, that the service refuses placeholder values, that `PANELOOM_PUBLIC_URL` is needed when the app is reached by another name than `127.0.0.1` or `localhost`, and how to read the token to sign in.

#### Scenario: Second run keeps the key

- **GIVEN** `deploy/.env` exists
- **WHEN** the quick start line is run again
- **THEN** the file is unchanged
