# eval-checks Specification

## Purpose
TBD - created by archiving change prompt-assumptions-and-polarity. Update Purpose after archive.

## Requirements

### Requirement: Checks for assumptions and polarity

The eval harness SHALL support case tags `assumptions`, `polarity` and `direction` (`unclear`, `higher_is_better` or `lower_is_better`), and the checks `assumptions_present`, `polarity_set`, `polarity_neutral_when_unclear` and `polarity_not_inverted`. `assumptions_present` SHALL fail a widget of a tagged case with no assumption, an empty one, more than 6, or one that contains a number found in the seed's rows. `polarity_set` SHALL fail a `KpiCard` or `delta` column without `polarity`. `polarity_neutral_when_unclear` SHALL fail unless `polarity` is `neutral` and one assumption mentions the direction. `polarity_not_inverted` SHALL fail the opposite of the tagged direction. Cases without a tag SHALL be checked exactly as before, and the scripted provider SHALL pass the new cases.

#### Scenario: Missing notes

- **WHEN** a tagged case's widget has no `assumptions`
- **THEN** the case fails with `assumptions_present`

#### Scenario: Unclear direction answered with a direction

- **WHEN** a case tagged `direction: unclear` gets `polarity: "higher_is_better"`
- **THEN** it fails with `polarity_neutral_when_unclear`

#### Scenario: Inverted direction

- **WHEN** a case tagged `lower_is_better` gets `higher_is_better`
- **THEN** it fails with `polarity_not_inverted`

#### Scenario: Old cases unchanged

- **WHEN** a case has no new tag
- **THEN** its result is the same as before this change

### Requirement: New cases

The case set SHALL gain about 8 cases carrying the new tags over the three seeded datasets (clear higher, clear lower, unclear direction, and a table with a delta column). Expected values SHALL come from a query on the seed. Adding them SHALL change no prompt and no prompt version.

#### Scenario: Scripted run

- **WHEN** the scripted run executes the whole set
- **THEN** every case passes

### Requirement: Three checks accept several components

The checks `has_component`, `limit_at_most` and `result_values` SHALL accept `component` as a string or a non-empty array of component names, and SHALL treat a widget as matching when its component is any of them: `has_component` counts the matching widgets, `limit_at_most` requires at least one matching widget and every one of them to have a limit at most `n`, and `result_values` compares the first matching widget. The case loader SHALL reject a `component` that is not a catalog component, an empty array, or an array on any other check. A case SHALL NOT be loosened beyond its stated component list or its `n`.

#### Scenario: Either component

- **WHEN** a case has `component` `["DataTable", "BarChart"]` and the answer has a `BarChart`
- **THEN** `has_component` passes

#### Scenario: A real error is still caught

- **WHEN** the same case has `limit_at_most` n 3 and the `BarChart` has limit 6
- **THEN** the check fails

#### Scenario: A bad case file

- **WHEN** a case has `component` `["Table"]`, `[]`, or an array on `result_scalar`
- **THEN** loading the case throws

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

### Requirement: A scale bound is not a number from the data

This requirement extends "Checks for assumptions and polarity". Before `assumptions_present` tests an assumption for a number that looks like data (three or more digits, or a grouped number), it SHALL remove the bounds of a percentage scale: `0 to 100`, `0-100` and `0–100` (spaces allowed around the dash or "to", matched as whole numbers) and `100 %` or `100%`, but not when the bound ends a grouped number (a digit right before it, or a digit and one `.`, `,` or space: "12,100%", "1 100%"; a comma after a word, as in "a percentage, 0-100", does not count). Any other number of three or more digits SHALL still fail the check.

#### Scenario: A percentage scale

- **WHEN** an assumption is "Values are read as percentages from 0 to 100."
- **THEN** `assumptions_present` passes for it

#### Scenario: A number from the data

- **WHEN** an assumption is "There are about 4500 leads.", "Read from 0 to 100; the peak was 873.", "Revenue grew 12,100%." or "Hosts ran at 1 100% of plan."
- **THEN** `assumptions_present` fails
