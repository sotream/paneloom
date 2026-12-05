## MODIFIED Requirements

### Requirement: Schema

`GET /api/v1/sources/:id/schema?samples=<n>` SHALL answer `200` with the group 3 `Schema` of the source, obtained by introspection with `redactDefaults: true`, the redactions of the stored settings (`redactColumns`) and `samples` (an integer from 0 to 5, default `0`; another value is `400` `invalid_request`). Sample values are raw rows of the source: they appear only when `samples` is above 0, only for an `editor` or an `admin` (a `viewer` asking for `samples` above 0 gets `403` `forbidden`; `samples=0` or none stays open to a `viewer`), only while the setting "Send sample values" (`includeSamples`) is on (with it off the answer has no samples, whatever the role), and never for redacted columns. Every redacted column SHALL also carry `hiddenBy`: `"pattern"` when the built-in name pattern (`SENSITIVE`, always on) hides it, otherwise `"setting"` (it is in `redactColumns`); a column hidden by both is `pattern`. The answer has no other new key and nothing is written to the source. Introspection failing because the source cannot be reached SHALL answer `502` `source_unreachable`.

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

#### Scenario: Why a column is hidden

- **GIVEN** the settings `redactColumns` `["leads.name"]` and a column `card_type`
- **WHEN** the schema is requested
- **THEN** `name` has `redacted: true` and `hiddenBy: "setting"`, `card_type` has `redacted: true` and `hiddenBy: "pattern"`, and a column that is not hidden has neither key
