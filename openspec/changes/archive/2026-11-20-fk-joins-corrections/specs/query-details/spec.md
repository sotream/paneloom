## MODIFIED Requirements

### Requirement: Query details name the joins and the table of a field

This requirement extends "Query details" and "Keyed query details". `describeQuery` and `queryDetails` SHALL, for a query with `joins`, add a line (and a `joins` key of `QueryDetails`, `null` when there is none) that says what was joined, in plain words and in the order resolved: "joined: customers, products" (the names of the joins, `as` where given, written "customers (as billing)" when `as` differs from `table`), without a key column, a relation name or a join type. A field of a joined table SHALL be written `<name>.<field>` in every line that names a field (a measure, a dimension, a filter, the period, the sort by field of a result alias is unchanged): "by customers.region as region", "customers.region is EU". A field of the base table (no `table`, or the base table's own name) SHALL stay as written without a join: "sum of amount as revenue". A condition on a joined column SHALL say what a missing match does only for `is_null` and `is_not_null` ("customers.region is empty or has no match" and "customers.region is not empty"). Lines of a query with no join SHALL be identical to what they were. The period of a query SHALL be (a) a two-bound filter (`between`) on the same (table, field) as a time bucket, or (b) a `between` on the BASE table whose bounds read as dates. A field is keyed by its table, so a bucket on `orders.created_at` and a filter on `customers.created_at` are not one period, and a `between` on a joined table's field is the period only when that very field is bucketed; otherwise it is an ordinary filter line ("customers.created_at is between ...") and is not left out of `filters`. Nothing SHALL be invented, no model is called, and the input is not changed.

#### Scenario: A joined grouping

- **WHEN** the query joins `customers` and groups by `region` of `customers`, with `sum` of `amount`
- **THEN** the lines say "joined: customers", "sum of amount as revenue", "by customers.region as region"

#### Scenario: A renamed join

- **WHEN** a join is `{ table: "addresses", as: "billing", via: "..." }` and a dimension uses `city` of `billing`
- **THEN** the lines say "joined: addresses (as billing)" and "by billing.city as city", and no relation name appears

#### Scenario: A joined between is the period only when its field is bucketed

- **GIVEN** a bucket on `born` of `customers` and a `between` on `born` of `customers`, and (second query) a `between` on `born` of `customers` with no bucket
- **WHEN** the details are made
- **THEN** the first filter is the period; the second is not, and it is listed with the other filters as "customers.born ..."

#### Scenario: Same field name in two tables

- **GIVEN** a bucket on `created_at` of the base and a `between` filter on `created_at` of `customers`
- **WHEN** the details are made
- **THEN** the filter is not read as the period

#### Scenario: No join

- **WHEN** every query of the existing tests is described
- **THEN** the lines and `QueryDetails` equal what they were, with `joins` `null`

#### Scenario: Empty value

- **WHEN** the condition is `is_null` on a joined column
- **THEN** the line reads "customers.region is empty or has no match"
