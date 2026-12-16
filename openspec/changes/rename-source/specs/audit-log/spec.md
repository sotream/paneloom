## ADDED Requirements

### Requirement: A renamed source is recorded

This requirement extends "Settings, new sources and access tokens are recorded". `PATCH /api/v1/sources/:id` that changes the name SHALL write one `settings` entry in the same transaction, with the actor, `status` `ok`, `durationMs` 0, the source's id as `sourceId`, no dashboard, no widget, no `sql` and no `params`, and `text` "Renamed source <old> to <new>", the names as stored. The text SHALL NOT hold a key or a connection detail.

#### Scenario: A rename is written

- **WHEN** an admin renames the source "sales_Q3" to "Sales Q4"
- **THEN** `GET /api/v1/runs?kind=settings` lists one new entry with the text "Renamed source sales_Q3 to Sales Q4", `sourceId` the source's id, `status` `ok`, and no dashboard

### Requirement: A rename leaves no other trace

Entries written earlier SHALL keep the name they were written with and SHALL NOT be rewritten. A call that changes only `currency`, sends the stored name or fails (`400`, `403`, `404`, a rolled-back transaction) SHALL write no rename entry. A rename SHALL NOT write a dashboard version.

#### Scenario: Older rows keep the old name

- **GIVEN** an entry "Added source sales_Q3 (CSV)" and a `replace` entry that names "sales_Q3"
- **WHEN** the source is renamed
- **THEN** both older entries read as before

#### Scenario: Nothing changed, nothing written

- **WHEN** a source is patched with `{ currency: "EUR" }`, or with its own name, or with an invalid name
- **THEN** no "Renamed source" entry is written

#### Scenario: No dashboard version

- **WHEN** a source used by three dashboards is renamed
- **THEN** none of the three gets a new version
