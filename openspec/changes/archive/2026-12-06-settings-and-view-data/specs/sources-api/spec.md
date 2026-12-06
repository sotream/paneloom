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

### Requirement: Settings show the hidden columns to an admin only

This requirement extends "Settings". `GET /api/v1/settings` and the answer of `PUT /api/v1/settings` SHALL hold `redactColumns` only when the caller's role is `admin`. For an `editor` or a `viewer`, whether a person, a group-mapped user or an API token with that role, the key SHALL be absent (not an empty list); the rest of the body (`includeSamples`, `categoryValues`, `model`, and `jobs` by its own rule) SHALL be as for an admin. Every role SHALL get `redactColumnsCount`, an integer: the number of entries of the stored list (`*.email` is one entry; the names hidden by the built-in pattern are not counted), so that Settings can show "Hidden columns · N columns" to everyone without giving names to non-admins. `PUT /api/v1/settings` stays `admin` only with the same body. The columns in `redactColumns` SHALL stay hidden for every role exactly as before: this changes what `/settings` reveals, not what is hidden.

#### Scenario: An admin reads the list

- **GIVEN** `redactColumns` is `["name"]`
- **WHEN** an admin calls `GET /api/v1/settings`
- **THEN** the body has `redactColumns` `["name"]` and `redactColumnsCount` `1`

#### Scenario: An editor and a viewer token

- **GIVEN** `redactColumns` is `["name"]`
- **WHEN** an API token with the role `editor`, and one with the role `viewer`, call `GET /api/v1/settings`
- **THEN** each answer is `200` without the key `redactColumns` and without the text `name`, with `redactColumnsCount` `1`, and the other keys are those of the admin's answer (the editor's with `jobs`, the viewer's without)

#### Scenario: The PUT answer

- **WHEN** an admin sends `PUT /api/v1/settings` with `{ includeSamples: false, redactColumns: ["name", "leads.stage"] }`, and an editor and a viewer send a valid `PUT`
- **THEN** the admin's `200` answer has `redactColumns` `["name", "leads.stage"]` and `redactColumnsCount` `2`; the editor's and the viewer's answers are `403` `forbidden` and the settings are unchanged

#### Scenario: Still hidden

- **GIVEN** `name` is in `redactColumns`
- **WHEN** a viewer reads the schema of a source with `leads.name`
- **THEN** `leads.name` is not shown as a plain column, as before

## ADDED Requirements

### Requirement: The settings PUT keeps the stored hidden columns when the field is omitted

`PUT /api/v1/settings` SHALL accept a body without `redactColumns`: the stored list stays as it is (a present value, valid or not, is handled as before). The privacy switches of Settings send no `redactColumns`, so that a Settings tab opened before a column was hidden in View data cannot put an older list back; "Hide from model" in View data and any editor of the list send the whole list.

#### Scenario: A switch with a stale tab

- **GIVEN** `redactColumns` `["name", "leads.stage"]` stored
- **WHEN** an admin sends `PUT /api/v1/settings` with `{ includeSamples: true }`
- **THEN** the answer is `200` with `includeSamples` `true`, `redactColumns` `["name", "leads.stage"]` and `redactColumnsCount` `2`

### Requirement: The dashboard list carries the creation time

`GET /api/v1/dashboards` SHALL give each dashboard `createdAt` (ISO 8601), so that Activity can tell dashboards with the same title apart.

#### Scenario: createdAt

- **WHEN** `GET /api/v1/dashboards` is sent
- **THEN** every dashboard has `createdAt` as an ISO 8601 string
