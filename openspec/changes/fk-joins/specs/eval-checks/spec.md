## ADDED Requirements

### Requirement: Checks for joins

`checkTypes` SHALL gain `uses_join`, `not_uses_join` and `join_via`, and two existing checks SHALL take an optional key. `uses_join` (`table`; optional `as`): some widget's `query.joins` has an entry with that `table` (and that `as`). `not_uses_join` (`table`, or `any: true`): no widget joins that table, or, with `any: true`, no widget has a join at all; a result with no widget passes. `join_via` (`table`, `via`): some join of that table has that `via`. `uses_column` and `added_groups_by` SHALL accept an optional `table`: the field is looked for with that reference (the base table's name matches a field with no `table`); without `table` they behave as before, and `queryFields` SHALL return `(table, field)` pairs internally so that two tables' same-named columns are not confused. A check naming a table that is not a table of the case's dataset SHALL be an `invalid_case` at load. The checks SHALL be listed in `docs/model.md`.

#### Scenario: uses_join

- **GIVEN** a widget that joins `customers` and `regions`
- **WHEN** `uses_join` is checked for `customers`, for `regions` and for `products`
- **THEN** the first two pass and the third fails

#### Scenario: not_uses_join any

- **WHEN** `not_uses_join` with `any: true` is checked on a result whose widgets have no `joins`, and on one that has a join
- **THEN** the first passes and the second fails with the table named

#### Scenario: join_via

- **WHEN** a join is `{ table: "addresses", via: "orders_billing_fk", as: "billing" }`
- **THEN** `join_via` for `addresses` and `orders_billing_fk` passes and for `orders_shipping_fk` fails

#### Scenario: Same column in two tables

- **GIVEN** a widget whose only `created_at` is `customers.created_at`
- **WHEN** `uses_column` `created_at` with `table` `orders` is checked, and with `table` `customers`
- **THEN** the first fails and the second passes

#### Scenario: Old cases

- **WHEN** the 74 existing cases are checked
- **THEN** their results are as before
