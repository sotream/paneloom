# value-variants Specification

## Purpose
TBD - created by archiving change value-variants. Update Purpose after archive.

## Requirements

### Requirement: Value variants

`IntrospectOptions` SHALL accept `variants?: boolean` (default `false`; any other type is `invalid_config`). With `variants: true`, the introspection of a PostgreSQL, MySQL/MariaDB or CSV source SHALL give a column `variants` as follows, in code and with no model.

The normalized key of a raw value is: the value in Unicode NFKC, every run of white space (every character with the Unicode `White_Space` property, so NBSP and the other Unicode spaces, and U+FEFF) replaced by one space, trimmed, then `toLowerCase()` (never a locale-dependent function). A group is the set of at least 2 distinct raw values of one column that have one key. A raw value whose key is empty is left out. Raw values that differ in anything the key removes are grouped; any other difference (a different letter, `Kiev` and `Київ`) is not.

A column is read when its logical type is `text`, it is not hidden (`redactColumns`, the hidden-columns setting and the default pattern; the `PERSONAL` list does not apply, because the read runs in code and sends nothing to the model, the owner's decision of 2026-11-16), it is not unique by the catalog, and it belongs to a table or materialized view (never a view). Each column SHALL be read by one read-only query in the introspection transaction (PostgreSQL in its own savepoint): its non-null values from at most the first 100 001 rows, grouped by the exact stored value, at most 1 001 groups of raw values. MySQL and MariaDB SHALL group by the binary value (`CAST(<column> AS BINARY)`), so that case and trailing spaces are not merged by a collation. The bounds are: at most 40 tables in schema order, at most 20 text columns per table in schema order, 2 seconds per statement and 10 seconds in all. A column with more than 1 000 distinct raw values, or a raw value longer than 100 characters, SHALL get no `variants`. A column whose query fails or times out, and every column after the budget is spent, SHALL get no `variants`, and the introspection SHALL NOT fail because of it. Without `variants`, no query of this requirement SHALL run and no `variants` field SHALL be present.

`variants` SHALL be `{ groups, rows, more?, partial? }`, with `rows` the number of non-null rows read for the column (at most 100 001; every count of the answer is over them, so a person's share of rows affected is `sum(group.rows) / rows` and no client computes it from anything else) and `groups` a non-empty array and no `variants` on a column with no group. A group SHALL be `{ name, rows, values, more? }`: `values` are `{ value, rows }`, the raw string exactly as stored (a trailing space or an NBSP is kept) and the number of rows that hold it among the rows read; `rows` is the sum over all raw values of the group; `name` is the suggested name, the raw value with the most rows; on a tie, a value that is already trimmed and single-spaced (no white space at either end, every white-space run one U+0020) is preferred, and among equals the first in UTF-8 byte order. At most 50 groups SHALL be kept per column, the ones with the most rows first (ties by `name` in byte order), and `more: true` is set on `variants` when others were cut. At most 20 values SHALL be kept per group, the ones with the most rows first (ties by byte order), and `more: true` is set on the group when others were cut. `partial: true` is set when the column had more than 100 000 non-null rows, which means that the counts are over the first 100 001 rows read. No value SHALL be logged or written to the application database.

#### Scenario: The dirty cities

- **GIVEN** the CSV `orders_dirty_cities.csv` whose `city` holds `Kyiv` (5 rows), `kyiv` (3), `KYIV` (2), `"Kyiv "` with a trailing space (1), `Kiev` (4) and `Київ` (6), and 7 other cities
- **WHEN** it is introspected with `variants: true`
- **THEN** `city.variants.groups` has exactly one group `{ name: "Kyiv", rows: 11, values: [{ value: "Kyiv", rows: 5 }, { value: "kyiv", rows: 3 }, { value: "KYIV", rows: 2 }, { value: "Kyiv ", rows: 1 }] }`, with the trailing space in the last value, and `Kiev` and `Київ` are in no group

#### Scenario: A tie names the first in byte order

- **WHEN** a column holds `Lviv` and `lviv`, 3 rows each
- **THEN** the group's `name` is `Lviv` (byte `4C` before `6C`)

#### Scenario: Non-breaking and double spaces

- **WHEN** a column holds `New York`, `New  York` (two spaces) and `New York` with U+00A0 between the words
- **THEN** they are one group of three values, each exactly as stored

#### Scenario: Unicode form

- **WHEN** a column holds `ﬁnance` (with the ligature U+FB01) and `Finance`
- **THEN** they are one group

#### Scenario: Blank values

- **WHEN** a column holds `""`, `" "` and U+00A0 only
- **THEN** none of them is in a group

#### Scenario: A hidden column

- **GIVEN** `city` is in `redactColumns`, or the column is named `password_hint`
- **WHEN** introspection runs with `variants: true`
- **THEN** the column has `redacted: true` and no `variants`, and no query read it

#### Scenario: A column named like personal data is read

- **WHEN** a column named `city` or `first_name` holds `Anna` and `anna` and introspection runs with `variants: true`
- **THEN** it has one group `Anna`

#### Scenario: Over the distinct cap

- **WHEN** a text column has 1 001 distinct raw values, or one raw value of 101 characters
- **THEN** it has no `variants`, and the other columns of the table still have theirs

#### Scenario: Not a text column, a view, a unique column

- **WHEN** a number column, a column of a view, and a text column that is the primary key are introspected
- **THEN** none has `variants`

#### Scenario: Caps

- **WHEN** a column has 51 groups, and one group has 21 raw values
- **THEN** `variants.groups` has 50 entries with `more: true` on `variants`, and that group has 20 values with `more: true` and `rows` of all 21

#### Scenario: A big table

- **WHEN** a table has 250 000 rows
- **THEN** the column has `partial: true` and the counts are over at most 100 001 rows

#### Scenario: A slow column

- **GIVEN** a column whose read exceeds 2 seconds
- **WHEN** introspection runs with `variants: true`
- **THEN** it succeeds, that column has no `variants` and the others have theirs

#### Scenario: MySQL collation

- **GIVEN** a MySQL column in a case-insensitive, pad-space collation holding `Kyiv`, `kyiv` and `Kyiv `
- **WHEN** introspection runs with `variants: true`
- **THEN** the three raw values are three values of one group, with their own counts

#### Scenario: Off

- **WHEN** introspection runs without `variants`
- **THEN** no column has `variants` and the queries sent are the ones sent before this change

#### Scenario: A tie prefers a clean spelling

- **WHEN** a column holds `New  York` (two spaces) and `New York`, 3 rows each, and `Lviv ` (trailing space) and `Lviv`, 2 rows each
- **THEN** the names are `New York` and `Lviv` (the clean spelling wins the tie)

#### Scenario: More rows wins over a clean spelling

- **WHEN** a column holds `New  York` with 4 rows and `New York` with 3
- **THEN** the name is `New  York`

#### Scenario: The rows read

- **WHEN** the dirty cities column of 40 non-null rows (and 5 null rows) is introspected with `variants: true`
- **THEN** `city.variants.rows` is `40`

### Requirement: Variants are cached and read through the schema route

The variants of a source SHALL be kept in the per-source cache of "The data checks are cached per source" of `quality-signals`, as a separate part of the entry, in memory only: the same 5 minutes, the same key (the hidden-column list and the redaction defaults), the same limit of 200 sources and the same invalidation. The entry SHALL be dropped when the source is changed, its CSV is replaced (`PUT /api/v1/sources/:id/csv`, so that "Replace file" is followed by new variants), the source is deleted, or the schema is read without `variants`; and every entry SHALL be dropped when `PUT /api/v1/settings` changes `qualitySignals`, `redactColumns` or `categoryValues`. The variants part does not depend on `qualitySignals`.

`GET /api/v1/sources/:id/schema?variants=1` SHALL answer as "Schema" of `sources-api` does, with `variants` on each column that has it (`introspect` with `variants: true`, `redactDefaults: true` and the stored `redactColumns`), and SHALL need the role `editor` or `admin`: a `viewer` gets `403` `forbidden`, as for `samples` above 0. It does not depend on `includeSamples`. A value other than `1` is `400` `invalid_request` with the issue "Must be 1." at `/variants`. When the cache holds a fresh variants part for the source and the key, the route SHALL reuse it and SHALL NOT send the variants queries; otherwise it SHALL compute and store it. Only the call without `variants` drops the entry (the refresh of the source screen), so a refresh followed by `variants=1` reads new values. A hidden column SHALL never carry `variants`, including right after it was added to the hidden columns. The answer without `variants` SHALL be exactly what it was before this change, for every role.

#### Scenario: An editor reads variants

- **WHEN** an editor sends `GET /api/v1/sources/<id>/schema?variants=1` for the dirty cities source
- **THEN** the column `city` has the group of "The dirty cities" and no other column of the answer has a key it did not have before

#### Scenario: A viewer

- **WHEN** a viewer sends it
- **THEN** the answer is `403` `forbidden`, and a viewer's plain schema call is unchanged

#### Scenario: A bad value

- **WHEN** `variants=0`, `variants=true` or `variants=` is sent
- **THEN** the answer is `400` `invalid_request` with the issue at `/variants`

#### Scenario: A second call reuses them

- **GIVEN** `variants=1` was answered 1 minute ago
- **WHEN** it is sent again
- **THEN** no variants query is sent to the source and the answer is the same

#### Scenario: Expiry

- **WHEN** it is sent 6 minutes after the first answer
- **THEN** the variants queries are sent again

#### Scenario: Replace file

- **GIVEN** cached variants for a CSV source
- **WHEN** its CSV is replaced by one without `kyiv` and `KYIV`, and `variants=1` is sent
- **THEN** the group holds only the values of the new file

#### Scenario: Refresh and settings

- **WHEN** the schema is read without `variants`, or an admin changes the hidden columns
- **THEN** the next `variants=1` computes the variants again

#### Scenario: A hidden column added

- **GIVEN** cached variants for `city`
- **WHEN** an admin adds `city` to the hidden columns and `variants=1` is sent
- **THEN** `city` has `redacted: true` and no `variants`

#### Scenario: Samples off

- **GIVEN** `includeSamples` is off
- **WHEN** an editor sends `variants=1`
- **THEN** the answer has `variants` and no `samples`

### Requirement: Variants never reach the model

The variants SHALL NOT be sent to a model, in any form. `SchemaInput` SHALL NOT accept `variants`, the prompt builder SHALL NOT read it, and `sourceSchemaOf` and `toSourceSchema` SHALL NOT carry it. No introspection that builds a prompt (generate, edit, chat) SHALL pass `variants`, and the cache SHALL NOT merge the variants part onto the schema of a prompt. No prompt of `generate`, `edit` or `chat` SHALL change by this capability, and no setting, egress category or Settings text is added. The variants (the groups read from the data) SHALL NOT be written to the logs, the audit log or the store. A value rule that a person accepted (`value-rules`) is the person's own decision and is stored with the source; it holds the spellings the person merged and the name, never the groups, counts or other values of the read. The spellings of a rule are sent to no model. Only its name, and only as `model-prompt` "The prompt tells the model about merged values" says, reaches the prompt of `generate`, `edit` and `chat`: for a column that already carries `values` in that prompt, or as the bare fact `"merged": true` for any other column.

#### Scenario: The prompt is byte-identical

- **GIVEN** two sources with the same schema and data checks, one whose text columns hold variants (`Kyiv`, `kyiv`) and one whose do not
- **WHEN** the generate, edit and chat prompts are built for each, after `variants=1` was read for the first
- **THEN** the prompt text of the two is byte-identical for each of the three, and no message contains `kyiv` or `KYIV`

#### Scenario: The schema of a prompt has no variants

- **WHEN** a schema that carries `variants` is given to the prompt builder
- **THEN** the data block has no `variants` and the same text as without them

#### Scenario: The egress description is unchanged

- **WHEN** `GET /api/v1/settings` is read before and after this change
- **THEN** `model.categories` has the same keys

#### Scenario: A stored rule is not a stored variant

- **GIVEN** a person merged four spellings of `city` in one group of fifty
- **WHEN** the store is dumped
- **THEN** it holds the rule of that one group, and no other group, count or value of the variants read

#### Scenario: A rule's spellings stay out of the prompt

- **GIVEN** a column `brand` with 40 distinct values (so no `values` in the prompt) and a rule that merges `Acme`, `ACME` and `Acme ` as `Acme`
- **WHEN** the prompts of `generate`, `edit` and `chat` are built
- **THEN** the column carries `"merged": true` and no message contains `Acme`, `ACME` or the name
