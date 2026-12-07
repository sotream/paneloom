## ADDED Requirements

### Requirement: A run entry carries the SQL to copy

An entry of `GET /api/v1/runs` that has `sql` SHALL also carry `copySql`: the query with every parameter filled in as a literal, by the rules of `copy-for-ai` "SQL for reading" (the same function, the dialect of the entry's source, no technical schema qualifier), and nothing else. An entry with no `sql` has no `copySql`. The field is additive and read-only: it is computed when the entry is read and stored nowhere, it adds no value that `sql` and `params` do not hold, and `sql` stays byte for byte what was run.

#### Scenario: Values filled in

- **GIVEN** a `run` entry whose `sql` has `"month" = $1 AND "day" >= $2` and whose `params` are `"month"` and `"2026-02-01"`
- **WHEN** the admin reads `GET /api/v1/runs`
- **THEN** the entry has `copySql` with `'month'` and `'2026-02-01'` in place of `$1` and `$2`, and `sql` is unchanged

#### Scenario: A quote

- **GIVEN** a param `O'Neil`
- **THEN** `copySql` holds `'O''Neil'`

#### Scenario: No SQL

- **GIVEN** a `chat` entry with no `sql`
- **THEN** it has no `copySql`
