## ADDED Requirements

### Requirement: The distinct option

`compile(spec, schema, options)` SHALL accept `options.distinct`. When it is true and the query has at least one dimension and no measure, the compiled SQL SHALL be `SELECT DISTINCT <dimensions> FROM ...` (the same select list, filters, order and limit as without the option), so that `limit` counts distinct rows. When the query has a measure, or no dimension, the option SHALL have no effect. Without the option the compiled SQL SHALL be what it was before, so a query of records keeps its duplicate rows. The compiled SQL SHALL pass the read-only check of the adapter.

#### Scenario: A column that repeats

- **WHEN** a query of one dimension "stage" and no measure, limit 50, is compiled with `distinct` over a table whose first 60 rows are all "new"
- **THEN** the SQL is `SELECT DISTINCT "stage" AS "stage" FROM ... LIMIT $1` and a run lists every distinct stage

#### Scenario: A null is one row

- **WHEN** the column holds nulls and the query is compiled with `distinct`
- **THEN** the result has at most one row with a null value

#### Scenario: Order by the alias

- **WHEN** the query orders by its dimension alias and is compiled with `distinct`
- **THEN** the SQL has `ORDER BY "<alias>" ASC NULLS LAST` after `SELECT DISTINCT` and it runs

#### Scenario: A measure makes it unnecessary

- **WHEN** the query has a measure and is compiled with `distinct`
- **THEN** the SQL is the same as without the option

#### Scenario: Records are not merged

- **WHEN** a query of dimensions and no measure is compiled without the option
- **THEN** the SQL has no `DISTINCT` and duplicate rows stay
