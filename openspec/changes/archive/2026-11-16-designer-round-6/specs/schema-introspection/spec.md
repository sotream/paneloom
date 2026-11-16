## ADDED Requirements

### Requirement: Enum order and distinct counts

Introspection of a PostgreSQL source SHALL give a column whose type, or whose domain's base type, is an enum `enumValues`: its labels in `pg_enum.enumsortorder` order, at most 200 (more gives none). `LogicalType` SHALL stay `text`. A `ResultColumn` of a dimension on such a column SHALL carry `enumOrder` with the same labels. Neither SHALL be sent to the model. Introspection SHALL also give a column `distinct`, an estimate of its distinct non-null values from `pg_stats.n_distinct` (a negative value is a fraction of `pg_class.reltuples`), in one query for the schema, with no table scan; a column with no statistics, or one the role may not read, or a hidden one, SHALL have none.

#### Scenario: An enum

- **WHEN** a table has a column of an enum type declared as new, qualified, won, lost
- **THEN** its `enumValues` are new, qualified, won, lost and a run's dimension column carries `enumOrder` the same

#### Scenario: A text column

- **WHEN** a column is text
- **THEN** it has no `enumValues`

#### Scenario: A count from statistics

- **WHEN** a table has been analysed and a column has 200 distinct values
- **THEN** its `distinct` is about 200 and no query read the table's rows

#### Scenario: No statistics

- **WHEN** a table has never been analysed
- **THEN** its columns have no `distinct`
