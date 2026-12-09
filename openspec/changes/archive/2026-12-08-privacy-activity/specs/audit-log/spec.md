## ADDED Requirements

### Requirement: Settings, new sources and access tokens are recorded

This requirement extends "What is recorded", "Changes of access are recorded" and "Jobs and notifications are recorded" without restating them. The audit log SHALL have one new kind, `settings`, and these changes SHALL write entries, each with the acting person's or token's actor, `status` `ok`, `durationMs` 0 and no widget, no `sql`, no `params`, in the same transaction as the change:

- **A privacy switch.** `PUT /api/v1/settings` SHALL write one `settings` entry for each switch whose stored value changes: `text` "Sample values: on" or "Sample values: off" (`includeSamples`), "Category values: on" or "…: off" (`categoryValues`), "Row counts and data checks: on" or "…: off" (`qualitySignals`), the labels of the Data & privacy rows (`settings-screen` "Where data goes"). A switch sent with the value it already has writes nothing.
- **A hidden column.** For each entry that the call adds to or removes from `redactColumns`, one `settings` entry with `text` "Column <entry> hidden" (added) or "Column <entry> no longer hidden" (removed), `<entry>` as the admin wrote it in the list (`email`, `leads.name`, `*.email`: a name or a pattern, never a value). A call that leaves the list as it is (or omits it) writes none.
- **A new source.** `POST /api/v1/sources` and `POST /api/v1/sources/csv` SHALL write one `settings` entry with `text` "Added source <name> (<type>)", `<type>` "PostgreSQL", "MySQL", "MariaDB" (a MySQL-type source the server found to be MariaDB, as the app labels it) or "CSV", and the new source's id as `sourceId`. The text SHALL NOT hold a host, a port, a database name, a user, a password, a connection URL, a certificate or a file name.
- **An access token.** `POST /api/v1/tokens` SHALL write one `access` entry (the existing kind, "Changes of access are recorded") with `text` "Created token <name> (<role>)", and `DELETE /api/v1/tokens/{id}` one with `text` "Revoked token <name> (<role>)", `<name>` the token's name and `<role>` `viewer`, `editor` or `admin`. Revoking a token that is already revoked (`204`) writes no entry. The text and the entry SHALL NOT hold the token value, its hash, its id, its expiry or any prefix or substring of the value.

A call that fails (`400`, `401`, `403`, `404`, a rolled-back transaction) writes no entry. One call that changes several things writes one entry for each, all or none. `GET /api/v1/runs?kind=settings` SHALL be accepted, the answer for an unknown kind SHALL list it ("Must be generate, edit, run, delete, chat, replace, export, alert, report, notify, job, access or settings."), and entries are read by the `admin` only, as every entry (`GET /api/v1/runs` stays `admin` only, `roles`). Nothing is written to a user data source. The `audit.kind` check SHALL allow `settings` through one migration (the next free number, `0025` when this was written) that rebuilds `audit_kind_check` and notes that it briefly locks `audit`, with the upgrade fixture of the store before it, as `upgrade-test` requires.

#### Scenario: A switch

- **GIVEN** `includeSamples` is false
- **WHEN** an admin sends `PUT /api/v1/settings` with `{ includeSamples: true }`
- **THEN** `GET /api/v1/runs?kind=settings` lists one entry with the admin as actor and `text` "Sample values: on"

#### Scenario: Nothing changed

- **WHEN** an admin sends `PUT /api/v1/settings` with the stored values, and one with an invalid body
- **THEN** the audit has no new entry

#### Scenario: Hidden columns

- **GIVEN** `redactColumns` `["email"]`
- **WHEN** an admin sends `PUT /api/v1/settings` with `{ includeSamples: false, redactColumns: ["leads.name"] }`
- **THEN** two `settings` entries exist, "Column leads.name hidden" and "Column email no longer hidden", and none holds a value of a column

#### Scenario: A source is added

- **WHEN** an admin registers a PostgreSQL source named "Shop" with a password `P`, and uploads a CSV named "orders.csv" as the source "Orders"
- **THEN** two `settings` entries exist, "Added source Shop (PostgreSQL)" and "Added source Orders (CSV)", with the new sources' ids, and none holds `P`, the host, the user or "orders.csv"

#### Scenario: Tokens

- **WHEN** an admin creates the `editor` token "Grafana sync" with value `T`, revokes it, and revokes it again
- **THEN** two `access` entries exist, "Created token Grafana sync (editor)" and "Revoked token Grafana sync (editor)", and no entry, text, log line or `GET /api/v1/runs` answer holds `T`, its SHA-256 or its id

#### Scenario: A failed call leaves nothing

- **WHEN** a token is requested with a role above the creator's (`400`), a source with an unreachable host is refused, and an editor sends `PUT /api/v1/settings` (`403`)
- **THEN** the audit has no new entry

#### Scenario: Only an admin reads them

- **WHEN** an editor and an admin send `GET /api/v1/runs?kind=settings`
- **THEN** the editor gets `403` and the admin the entries

#### Scenario: The migration

- **WHEN** `paneloom migrate` runs on the fixture of the store before the migration
- **THEN** the old migrations keep their checksums, the new one is applied, and an entry of kind `settings` can be written
