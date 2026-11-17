## ADDED Requirements

### Requirement: A hidden column is always flagged

`introspect` SHALL set `redacted: true` on every column that Settings hide (a bare name or `table.column` in `redactColumns`) or that the default redaction pattern matches (unless `redactDefaults` is `false`), for every combination of options: with `samples` and `values` absent or off as well as on, and for a column of type `other`. A flagged column SHALL have no `samples`, no `values` and no `enumValues`. The flag is what the validator view, the prompt and the compiler go by.

#### Scenario: Flag with no sampling

- **WHEN** `introspect(conn, { redactColumns: ["note"] })` is called with no `samples` and no `values`
- **THEN** `note` has `redacted: true` and a column named `password` has it too; no other column has it

## MODIFIED Requirements

### Requirement: Mapping to the group 2 SourceSchema

`toSourceSchema(sourceId: string, schema: Schema): SourceSchema` SHALL return `{ sources: { [sourceId]: { tables: [{ name, columns: [{ name, type }] }] } } }` with tables and columns in the same order, WITHOUT any column whose `redacted` is `true` (a query on it is then an unknown column), and no other keys (no `nativeType`, `nullable`, `samples`, `redacted`). A table whose columns are all hidden stays, with an empty `columns`. It SHALL NOT modify its input. The result SHALL be accepted by `validateDashboard(dashboard, { schema })` of `@paneloom/catalog` without further conversion.

#### Scenario: Fixture mapping

- **WHEN** `toSourceSchema("crm", await introspect(conn))` is called on the fixture
- **THEN** the result equals `{ sources: { crm: { tables: [{ name: "accounts", columns: [{ name: "id", type: "number" }, { name: "email", type: "text" }] }, { name: "events", columns: [{ name: "id", type: "number" }, { name: "kind", type: "text" }, { name: "amount", type: "number" }, { name: "happened_at", type: "timestamp" }, { name: "ok", type: "boolean" }, { name: "note", type: "text" }] }] } } }`

#### Scenario: Used by the catalog validator

- **GIVEN** a dashboard with one `KpiCard` over source `crm`, table `events`, measure `{ "agg": "sum", "field": "amount", "alias": "total" }`, and another with `field` `"nope"`
- **WHEN** both are validated with `{ schema: toSourceSchema("crm", schema) }`
- **THEN** the first is `ok` and the second has an `unknown_column` issue

#### Scenario: Pure

- **WHEN** `toSourceSchema` is called on a deeply frozen `Schema` that has samples
- **THEN** it does not throw and the output has no `samples` anywhere

#### Scenario: A hidden column is left out

- **WHEN** `toSourceSchema("crm", schema)` is called on a schema where `events.note` has `redacted: true`
- **THEN** the columns of `events` are the others, in order, and `validateDashboard` of a widget with `field` `"note"` reports `unknown_column`
