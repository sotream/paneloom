## ADDED Requirements

### Requirement: Six join issue codes and per-table schema-aware checks

This requirement extends "Validator API and result shapes" and "Schema-aware checks". `issueCodes` SHALL gain `join_no_relation`, `join_ambiguous`, `join_fan_out`, `join_limit`, `join_alias` and `join_disabled`, each with the meaning of the same-named `resolveJoins` issue of `query-joins`, `path` pointing to the offending `/joins/<k>` (or `/joins` for the count), `allowed` where `resolveJoins` gives it (the relation names of `join_ambiguous`; for `join_no_relation` and `join_fan_out` the names of the tables that are related by an allowed relation to an attached table, at most 50) and no `expected` or `received`. Each message SHALL be a plain sentence that tells the model what to do ("orders has many order_items: start from order_items and join orders", "There are two relations from orders to addresses: say which with via"), and SHALL NOT name a hidden column, a relation that is not in `schema`, or a table that is not in `schema`.

With `options.schema`, for a widget whose `query.source` and `query.table` are found, the validator SHALL, after the table check and before the column checks, call `resolveJoins(query, source.relations ?? [])`; a `join_*` issue stops the checks of that widget's query below the join level (as an unknown table does), a join `table` that is not a table of the source is `unknown_table` at `/joins/<k>/table` with `allowed` the table names. It SHALL then check each field reference against the columns of the table its `table` names (the base table when absent) with the existing rules: `unknown_column` (with that table's column names in `allowed`), `type_mismatch`, the `Filter` rules, the operator and value fits. A `table` on a reference that names no join and not the base is `unknown_table` at the reference. A Filter widget with `joins` or a reference `table` is `invalid_value` at the key, and so is a `table` on a measure with no `field`. When the source has no `relations` (absent or empty) any join is `join_no_relation`. A widget with no `joins` and no reference `table` SHALL be validated exactly as before, with the same issues in the same order. The `distinct` count of a column (the Filter rule) SHALL be that of the column of the table the reference names.

#### Scenario: A valid join

- **GIVEN** a schema with `orders`, `customers` and the relation `orders_customer_fk`, and the widget of the first scenario of `query-joins`
- **WHEN** it is validated with the schema
- **THEN** the result is ok

#### Scenario: One to many

- **GIVEN** the same schema with `order_items` to `orders`, and a widget on `orders` that joins `order_items`
- **WHEN** it is validated
- **THEN** the only error is `join_fan_out` at `/widgets/0/query/joins/0` and its message names `order_items` as the table to start from

#### Scenario: Ambiguous

- **GIVEN** two relations from `orders` to `addresses`
- **WHEN** a widget joins `addresses` with neither `via` nor `as`
- **THEN** the error is `join_ambiguous` with `allowed` the two names

#### Scenario: A joined column that does not exist

- **WHEN** a dimension is `{ field: "regoin", table: "customers" }`
- **THEN** the error is `unknown_column` at `/widgets/0/query/dimensions/0/field` with `allowed` the columns of `customers`

#### Scenario: A hidden joined column is unknown

- **GIVEN** `customers.tax_id` is not in the schema's columns (hidden)
- **WHEN** a measure uses it with `table: "customers"`
- **THEN** the error is `unknown_column` and `allowed` does not list it

#### Scenario: No relations in the schema

- **WHEN** a widget with a join is validated against a source with no `relations`
- **THEN** the error is `join_no_relation`

#### Scenario: Nothing changes without joins

- **WHEN** every widget of the existing tests is validated
- **THEN** the results are equal to before this change
