# data-table-contract Specification

## Purpose
TBD - created by archiving change change-bar-chart-and-data-table-contract. Update Purpose after archive.

## Requirements

### Requirement: DataTable columns

A `DataTable` SHALL have `columns`: 1 to 8 objects with `field` (an alias of one of the query's measures or dimensions), `label` (1 to 24 characters of safe text), `type` (`text`, `number`, `currency`, `percent`, `date` or `delta`) and `priority` (1, 2 or 3). `field` values SHALL be distinct. `pageSize` SHALL NOT be accepted.

#### Scenario: A valid table

- **WHEN** a table has three columns with labels, types and priorities
- **THEN** it validates

#### Scenario: A field that is not in the query

- **WHEN** a column's `field` names no alias of the query
- **THEN** validation fails and names `/props/columns/<index>/field`

#### Scenario: Too many columns or a long label

- **WHEN** there are 9 columns, or a label of 25 characters
- **THEN** validation fails

#### Scenario: Duplicate fields

- **WHEN** two columns have the same `field`
- **THEN** validation fails

### Requirement: Delta columns

A column of type `delta` SHALL have `previous`, the alias of another numeric measure of the query, and MAY have `polarity` (`higher_is_better`, `lower_is_better` or `neutral`). A column of another type SHALL NOT have `previous` or `polarity`.

#### Scenario: A valid delta

- **WHEN** a `delta` column has `previous` naming a measure of the query
- **THEN** it validates

#### Scenario: A delta without previous

- **WHEN** a `delta` column has no `previous`
- **THEN** validation fails

#### Scenario: Polarity on a number

- **WHEN** a `number` column has `polarity`
- **THEN** validation fails

### Requirement: Sort and threshold

A `DataTable` MAY have `sort`, `{ field, direction }` with `direction` `asc` or `desc` and `field` the `field` of one of its columns, and MAY have `threshold`, `{ field, value, direction }` with `field` a `number`, `currency` or `percent` column, `value` a finite number and `direction` `above` or `below`.

#### Scenario: Sort by a shown column

- **WHEN** `sort` names a column's field
- **THEN** it validates

#### Scenario: Sort by an unshown field

- **WHEN** `sort` names a field that no column has
- **THEN** validation fails and names `/props/sort/field`

#### Scenario: A threshold on text

- **WHEN** `threshold` names a `text` column
- **THEN** validation fails
