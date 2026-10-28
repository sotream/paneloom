## ADDED Requirements

Scenarios use `ENV` for a valid environment of the group 1 variables (`DATABASE_URL`, and so on) and `T` for a valid token, `K` for a valid key (64 hex characters).

### Requirement: New variables

`docs/configuration.md` and the loader SHALL cover these variables, read only by `serve` (`migrate` and `healthcheck` ignore them), each secret also as `NAME_FILE` with the group 1 rules:

| Variable | Secret | Required | Default | Valid values |
| --- | --- | --- | --- | --- |
| `AUTH_TOKEN` | yes | yes | none | 16 to 256 printable ASCII characters (0x21 to 0x7E), no whitespace |
| `SECRET_KEY` | yes | yes | none | 64 hex characters, or base64 (standard or URL-safe, padded or not) of exactly 32 bytes |
| `SANDBOX_WRITER_URL` | yes | no | none | `postgres://` or `postgresql://` URL with a host |
| `SANDBOX_READER_URL` | yes | no | none | same |
| `QUERY_TIMEOUT` | no | no | `15` | integer seconds, 1 to 300 |
| `QUERY_MAX_ROWS` | no | no | `10000` | integer, 1 to 100000 |

`SANDBOX_WRITER_URL` and `SANDBOX_READER_URL` SHALL be set together or not at all, and SHALL differ from each other in user name. The model variables of `docs/model.md` (`MODEL_PROVIDER`, `MODEL_ALLOW_REMOTE`, `OLLAMA_*`) SHALL be validated by `serve` through `loadModelConfig`; their problems are reported together with the others, one line each, in the group 1 format. Values of secret variables SHALL never appear in any problem line.

#### Scenario: Missing secrets

- **WHEN** `paneloom serve` is run with `ENV` and neither `AUTH_TOKEN` nor `SECRET_KEY`
- **THEN** it exits `1` and stderr is `paneloom: invalid configuration` followed by one line for `AUTH_TOKEN` and one for `SECRET_KEY`, and no server was started

#### Scenario: Bad values

- **WHEN** `serve` is run with `AUTH_TOKEN=short`, `SECRET_KEY` of 63 hex characters, `QUERY_TIMEOUT=0`, `QUERY_MAX_ROWS=100001`, `SANDBOX_WRITER_URL` set and `SANDBOX_READER_URL` unset, `OLLAMA_TIMEOUT=x`
- **THEN** it exits `1` with one problem line for each of the six variables named (the pair counts as one problem naming `SANDBOX_READER_URL`), and none of the values appears in the output

#### Scenario: Key formats

- **WHEN** `serve` is started with `SECRET_KEY` as 64 hex characters, then as base64 of 32 bytes, then as unpadded URL-safe base64 of 32 bytes
- **THEN** every start succeeds and `/readyz` answers `200`

#### Scenario: File variants

- **WHEN** `serve` is started with `AUTH_TOKEN_FILE` naming a file that holds `T` and a trailing newline
- **THEN** requests with the bearer token `T` are accepted

#### Scenario: Other commands

- **WHEN** `paneloom migrate` and `paneloom healthcheck` are run with no new variable set
- **THEN** both behave as before this change

#### Scenario: Sandbox is not the store

- **WHEN** `serve` is started with `SANDBOX_WRITER_URL` and `SANDBOX_READER_URL` that name the same host, port and database as `DATABASE_URL`
- **THEN** it exits `1` with a problem line naming `SANDBOX_WRITER_URL`

### Requirement: Workspace edges and documents

The declared workspace dependency edges SHALL be those of the group 4 change plus `backend -> catalog`, `backend -> data` and `backend -> model`; `@paneloom/backend` SHALL add no other new dependency. `docs/configuration.md` SHALL list every variable of the table above, in the same table form as the group 1 variables, and `docs/api.md` SHALL exist and name every route of this change. The Compose example and the Kubernetes, ECS, Nomad and Cloud Run examples of group 1 SHALL set `AUTH_TOKEN` and `SECRET_KEY` from secrets, never as literal values in the file.

This requirement amends `monorepo-skeleton` and `model-package` (declared edges) and `configuration` (variable list) of earlier changes.

#### Scenario: Edges

- **WHEN** the `workspace:*` dependencies of the seven packages are listed
- **THEN** they are those of group 4 plus `backend -> catalog`, `backend -> data`, `backend -> model`

#### Scenario: Dependencies of the backend

- **WHEN** `packages/backend/package.json` is read
- **THEN** its `dependencies` are exactly `fastify`, `pg`, `pino`, `@paneloom/catalog`, `@paneloom/data`, `@paneloom/model`

#### Scenario: Examples carry no secret

- **WHEN** the files under `deploy/` are searched for `AUTH_TOKEN` and `SECRET_KEY`
- **THEN** each occurrence references a secret (`secretKeyRef`, `secrets`, `valueFrom`, `${...}` or `_FILE`), never a literal value, and `kubeconform` and `docker compose config` still pass on the examples

#### Scenario: Docs

- **WHEN** `docs/configuration.md` is read
- **THEN** every variable of the table appears in it with its default
