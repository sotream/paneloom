## MODIFIED Requirements

### Requirement: Schema

`GET /api/v1/sources/:id/schema?samples=<n>` SHALL answer `200` with the group 3 `Schema` of the source, obtained by introspection with `redactDefaults: true`, the redactions of the stored settings (`redactColumns`) and `samples` (an integer from 0 to 5, default `0`; another value is `400` `invalid_request`). Sample values are raw rows of the source: they appear only when `samples` is above 0, only for an `editor` or an `admin` (a `viewer` asking for `samples` above 0 gets `403` `forbidden`; `samples=0` or none stays open to a `viewer`), only while the setting "Send sample values" (`includeSamples`) is on (with it off the answer has no samples, whatever the role), and never for redacted columns. Introspection failing because the source cannot be reached SHALL answer `502` `source_unreachable`.

#### Scenario: Schema of the CRM source

- **WHEN** `GET /api/v1/sources/<id>/schema` is sent for the registered `CRM`
- **THEN** the body has `namespace` `"crm"` and one table `leads` whose columns `id`, `name`, `stage`, `amount`, `created_at`, `closed` have the logical types of `packages/catalog/fixtures/source-schema.crm.json`, and no column has a `samples` key

#### Scenario: Samples and redaction

- **GIVEN** the settings `redactColumns` `["name"]`
- **WHEN** the schema is requested with `samples=2`, and with `samples=6`
- **THEN** the first has at most 2 samples for each non-redacted column and none for `name` (which carries `redacted: true`), the second is `400` `invalid_request`

#### Scenario: Samples are for editors and follow the setting

- **GIVEN** `includeSamples` is off, then on
- **WHEN** an `editor` asks for `samples=3`, and a `viewer` asks for `samples=3` and for no samples
- **THEN** the editor's answer has no samples while the setting is off and samples while it is on; the viewer's first request is `403` and the second `200` without samples

#### Scenario: Source goes away

- **GIVEN** the database of the source stopped
- **WHEN** the schema is requested
- **THEN** the status is `502` `source_unreachable` and the service still answers `/livez` `200`

## ADDED Requirements

### Requirement: One shared pool per source

The service SHALL open at most one connection pool per source and replica and reuse it for every run, schema read and validation of that source, instead of opening one for each call. The pool SHALL hold at most `SOURCE_POOL_SIZE` (default 8, an integer from 1 to 100, another value a configuration error naming the variable) sessions to the source; further calls wait for a free session within the connect timeout. It SHALL be found by the id of the source, never by its address or credentials, and the decrypted address SHALL be used only to open it and SHALL NOT be stored in the registry, a key, a log line or an error. A pool SHALL be closed when its source is deleted, when the stored address, schema or dataset of the source changed (the next call opens a new one), when nobody used it for 5 minutes, and on shutdown. The sessions SHALL keep every setting of the read-only enforcement of the Postgres adapter.

#### Scenario: Reuse

- **WHEN** four runs of one source follow each other
- **THEN** the same database session serves all four and the source sees no new connection for runs two to four

#### Scenario: Bound

- **GIVEN** `SOURCE_POOL_SIZE=2`
- **WHEN** six runs of the source are in flight
- **THEN** the source never has more than 2 sessions of `paneloom-source`

#### Scenario: Close on delete

- **WHEN** the source is deleted
- **THEN** its sessions are gone within a second
