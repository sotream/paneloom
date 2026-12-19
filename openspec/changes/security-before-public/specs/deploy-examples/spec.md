## ADDED Requirements

### Requirement: The Compose database passwords are required

`deploy/compose.yaml` SHALL read `PANELOOM_DB_PASSWORD`, `PANELOOM_SANDBOX_WRITER_PASSWORD` and `PANELOOM_SANDBOX_READER_PASSWORD` with `${VAR:?message}` (the message names the variable and `openssl rand -hex 16`), as `PANELOOM_AUTH_TOKEN` and `PANELOOM_SECRET_KEY`, and SHALL contain no default password. This replaces the dev-only defaults of "A complete Compose quick start" and the sentence "the documented dev-only Compose default" in the requirement on files under `deploy/`.

#### Scenario: One missing

- **WHEN** `docker compose -f deploy/compose.yaml config -q` is run with all five variables except `PANELOOM_SANDBOX_READER_PASSWORD`
- **THEN** it exits non-zero and the message names that variable

#### Scenario: All set

- **WHEN** it is run with all five set
- **THEN** it exits `0`

#### Scenario: No default left

- **WHEN** the file is searched for `dev-only`
- **THEN** there is no match
