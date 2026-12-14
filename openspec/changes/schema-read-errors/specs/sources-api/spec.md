## MODIFIED Requirements

### Requirement: Schema

`GET /api/v1/sources/:id/schema?samples=<n>` SHALL answer `200` with the group 3 `Schema` of the source, obtained by introspection with `redactDefaults: true`, the redactions of the stored settings (`redactColumns`) and `samples` (an integer from 0 to 5, default `0`; another value is `400` `invalid_request`). Sample values are raw rows of the source: they appear only when `samples` is above 0, only for an `editor` or an `admin` (a `viewer` asking for `samples` above 0 gets `403` `forbidden`; `samples=0` or none stays open to a `viewer`), only while the setting "Send sample values" (`includeSamples`) is on (with it off the answer has no samples, whatever the role), and never for redacted columns. Every redacted column SHALL also carry `hiddenBy`: `"pattern"` when the built-in name pattern (`SENSITIVE`, always on) hides it, otherwise `"setting"` (it is in `redactColumns`); a column hidden by both is `pattern`. The answer has no other new key and nothing is written to the source. Reading the schema SHALL answer a failure by its kind, as “Schema read failures” says: the source cannot be reached is `502` `source_unreachable`, the time limit is `504` `query_timeout`, any other failure of the source is `502` `source_error`.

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

#### Scenario: Schema read timeout

- **GIVEN** a source whose catalog query hits the time limit
- **WHEN** the schema is requested
- **THEN** the status is `504` `query_timeout` with the message "The query took too long.", not `source_unreachable`

#### Scenario: Schema read permission denied

- **GIVEN** a source whose database user may not read a catalog table the introspection needs
- **WHEN** the schema is requested
- **THEN** the status is `502` `source_error` with the message "The data source returned an error." and the body has no text of the driver

#### Scenario: Schema read execution failure

- **GIVEN** a source whose catalog query fails with an error that is neither a connection failure nor a timeout
- **WHEN** the schema is requested
- **THEN** the status is `502` `source_error`, the service still answers `/livez` `200`, and one `warn` log line names the code `execution_failed`

#### Scenario: Why a column is hidden

- **GIVEN** the settings `redactColumns` `["leads.name"]` and a column `card_type`
- **WHEN** the schema is requested
- **THEN** `name` has `redacted: true` and `hiddenBy: "setting"`, `card_type` has `redacted: true` and `hiddenBy: "pattern"`, and a column that is not hidden has neither key

## ADDED Requirements

### Requirement: Schema read failures

Every path that reads the schema of a stored source (the schema route with and without `variants`, the prompt of `generate`, `edit` and chat, the run of a widget, the check of a dashboard on save and the scheduled runs) SHALL map a failure of the read by the code of the data error, and the same way everywhere:

| Code of the data error | Answer |
| --- | --- |
| `connection_failed`, `connection_closed` | `502` `source_unreachable`, "The data source could not be reached." (unchanged) |
| `timeout` | `504` `query_timeout`, "The query took too long." |
| `cancelled` | not mapped by the read: the data error passes up unchanged, and the run of a widget answers it as it does for its own query (nothing is answered, the client has gone) |
| any other code (`permission_denied`, `execution_failed`, `unsupported_capability` and the rest) | `502` `source_error`, "The data source returned an error." |

The message of `source_error` SHALL be that fixed text: the text of the driver, SQL, names and values never reach the answer. A read that is mapped (every row but `cancelled`) SHALL write one `warn` log line with the data error code and the source id, and no driver text, SQL or values. The registration of a source and `POST /api/v1/sources/test` are not changed: they keep `422` `source_unreachable` with the `reason` for every failure of their read, whatever the code. The run of a widget by a person SHALL record the audit status `timeout` for `query_timeout` and `rejected` for `source_error` (no `reason`). A failed fire of a job SHALL take the error class `query_timeout` for `query_timeout` and `internal` for `source_error`; `source_error` is not transient, so it is not retried in the slot.

#### Scenario: A connection failure is still unreachable

- **GIVEN** the database of the source stopped
- **WHEN** the schema is read by the schema route, by a widget run and by a generation
- **THEN** each answers `502` `source_unreachable`

#### Scenario: Timeout in a widget run

- **GIVEN** a catalog query that hits the time limit during the schema read of a widget run
- **WHEN** the widget is run
- **THEN** the answer is `504` `query_timeout`, the audit row has status `timeout`, and a scheduled fire of the same widget records the error class `query_timeout` and is retried in its slot

#### Scenario: Other failure in a generation

- **GIVEN** a source whose catalog read fails with `permission_denied`
- **WHEN** `POST /api/v1/generate` is sent for it
- **THEN** the answer is `502` `source_error`, no model is called and no text of the driver is in the answer or the log

#### Scenario: A scheduled fire does not retry a source error

- **GIVEN** a source whose catalog read fails with `execution_failed`
- **WHEN** a scheduled fire runs its widget
- **THEN** the run ends with the error class `internal` after one attempt

#### Scenario: Registration keeps its answer

- **WHEN** a source is registered or tested and its catalog read fails with `permission_denied`
- **THEN** the answer is `422` `source_unreachable` with a `reason`, as before

#### Scenario: The log line

- **WHEN** a schema read fails with `timeout`
- **THEN** one `warn` line has the code `timeout` and the source id, and no SQL, value or text of the driver
