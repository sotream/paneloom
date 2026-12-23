# project-docs Specification

## Purpose
TBD - created by archiving change add-hardening-and-docs. Update Purpose after archive.

## Requirements

### Requirement: README and guides

`README.md` SHALL say what Paneloom is, show the first run in at most five commands (clone, `docker compose -f deploy/compose.yaml --profile ollama up -d --build --wait`, pull a model, open the address, sign in with the token), name the status honestly (private early version, not yet licensed, no published image, one shared token), describe in one paragraph where data goes (a link to `docs/security.md`), and link every guide. These guides SHALL exist: `docs/install.md` (Compose, Kubernetes, ECS, bare image, requirements, first sign-in, connecting a read-only role, a model), `docs/security.md` (the security model for users: read-only by construction, what the model sees, samples and hidden columns, where secrets live, the CSP, reporting), `docs/operations.md` (probes, logs, migrations, backup and restore of the internal store, replicas, sizing limits `QUERY_TIMEOUT` and `QUERY_MAX_ROWS`, rotating `AUTH_TOKEN`, why `SECRET_KEY` must not change), `docs/upgrade.md` (versions, migration order, rollback of the image, what a dashboard migration is), `docs/extending.md` (a model provider, a data connector, an extra catalog component: the stable extension points and the files to touch). `docs/README.md` SHALL list every file in `docs/` with one line each. The README SHALL keep the designer credit placeholder and the licence line as they are, without contact details.

#### Scenario: Files and links

- **WHEN** every relative Markdown link in `README.md` and `docs/*.md` is resolved
- **THEN** each target exists, and `docs/README.md` mentions every file in `docs/`

#### Scenario: Complete references

- **WHEN** `docs/configuration.md` and `docs/api.md` are compared with `ENV_VARS` and the route table of the API
- **THEN** every variable and every route is documented (this holds already and SHALL keep holding)

#### Scenario: First run is short

- **WHEN** the "Run it" section of `README.md` is read
- **THEN** it has at most five commands in fenced code blocks and names the sign-in token variable

#### Scenario: Honest status and no private data

- **WHEN** the repository files are searched for the designer's contact details and for credential shapes (private key headers, cloud key prefixes, URLs with a password other than the documented dev values)
- **THEN** there is no match, and the README says that the licence is not decided and that no image is published

### Requirement: Changelog

`CHANGELOG.md` SHALL follow the Keep a Changelog layout with a section "Unreleased", a section per released version, and below them the development log before the first release, by group, and SHALL say that versions follow semantic versioning. `docs/upgrade.md` SHALL link it.

#### Scenario: Groups listed

- **WHEN** `CHANGELOG.md` is read
- **THEN** it has an entry for each of groups 1, 2, 3, 4, 6a, 6b and 7, and the text of the newest version is short enough for a GitHub release
