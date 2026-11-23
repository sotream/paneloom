## ADDED Requirements

### Requirement: Customer totals count each customer once

`shop-customer-order-totals` SHALL group by customer id: its `result_values` (DataTable, `anyColumnOrder`) expects `[id, name, total]` for the 60 customers with orders, with or without the empty group `[null, null, 150]` (`any_of`). Ids 21 and 51 are both "Dana Smith", with 412.5 and 555. Its scripted answer groups by `customers.id` and `customers.name`. It is the only scripted file of the simple tier that changes, and the hash guards record its new hash.

#### Scenario: Two customers with one name

- **WHEN** the case runs in execute mode with its scripted answer, and with an answer grouped by `customers.name` alone
- **THEN** the first passes and the second fails, because it has one row of 967.5 for "Dana Smith"

#### Scenario: The guards

- **WHEN** the simple-tier hash tests run
- **THEN** every scripted file of the 89 matches its recorded hash, the new hash of `shop-customer-order-totals` included

### Requirement: Result rows in any column order

`result_values` SHALL accept `anyColumnOrder` (boolean, default `false`). When it is `true`, a result row matches an expected row when both hold the same cells as a multiset, with numbers within `tolerance`; the rows are still compared as a multiset, and the BarChart `top` rule is unchanged. When it is `false`, the cells are compared by position, as before.

#### Scenario: Swapped dimensions

- **GIVEN** the expected rows `[["business", "Toys", 3757.5]]` with `anyColumnOrder`
- **WHEN** the result is `[["Toys", "business", 3757.5]]`, then `[["Toys", "business", 3757]]`
- **THEN** the first passes and the second fails; without `anyColumnOrder` both fail

### Requirement: Cases accept each reasonable reading

For each case of design.md "Unfair cases", the case SHALL accept, through `any_of`, every reading listed there, with the expected values listed there. An alternative that leaves rows out by value (an outlier, a status, a transaction type) SHALL also check `assumptions_present`; one that only leaves out the empty group SHALL NOT need it. For these cases this replaces the rules that case files do not change and that no check is loosened.

#### Scenario: Revenue as order lines

- **WHEN** `shop-revenue-by-region` gets revenue as the sum of `order_items.line_total` by `regions.country`, without the empty group
- **THEN** it passes with Germany 13717.5, Japan 13457.5, Brazil 13727.5 and United States 13332.5

#### Scenario: The outlier left out, and said

- **WHEN** `infra-max-memory` gets the maximum of `memory_percent` readings up to 100 (79), with an assumption, and then without any assumption
- **THEN** the first passes and the second fails

#### Scenario: Category within the depth limit

- **WHEN** `aw-units-by-category-too-deep` gets units from `transactionhistory` (type `S`) by `productcategory.name`, with an assumption about the period
- **THEN** it passes with Accessories 45738, Bikes 36586, Clothing 35749 and Components 20290, and a `failed` result fails the case

#### Scenario: The won reading of a deal

- **WHEN** `crm-largest-deal` gets the maximum `amount` of leads with `stage` `eq` `won`
- **THEN** it passes with 10000, and the maximum over every lead passes with 1000000

### Requirement: Loose cases are tightened

Each case of design.md "Loose cases" SHALL gain the checks listed there, so that the wrong answer listed beside it fails. Each of these cases SHALL still pass with its scripted answer, which SHALL NOT change. For these cases this replaces the rules that case files do not change.

#### Scenario: A filter with its value

- **WHEN** `aw-online-orders-per-month-2024` gets its chart filtered on `onlineorderflag` `eq` `false`
- **THEN** the case fails in static mode

#### Scenario: Unanswerable means a question

- **WHEN** `aw-unanswerable-web-traffic` gets a dashboard on a column that does not exist, so that the result is `failed`
- **THEN** the case fails, and a clarification passes

#### Scenario: Two filters are not a count

- **WHEN** `crm-filter-by-source` gets two Filter widgets and no KpiCard
- **THEN** the case fails

### Requirement: Known answers of a case

A case MAY have `scripted/<id>.alternatives.json` (answers that SHALL pass) and `scripted/<id>.wrong.json` (answers that SHALL fail). Each is an array of `{ what, responses }`. They SHALL run in execute mode against the loaded seed, for every dataset. Every alternative of a top-level `any_of` SHALL be passed by the scripted answer or by an alternative. Every case this change edits SHALL have a wrong file. `offlineOnly` cases are exempt.

#### Scenario: An alternative that fails

- **GIVEN** an entry of `crm-won-amount-by-owner.alternatives.json` whose query groups by `source`
- **WHEN** the integration test runs
- **THEN** it fails and names the case and the entry's `what`

#### Scenario: A wrong answer that passes

- **GIVEN** an entry of `aw-online-orders-per-month-2024.wrong.json` that filters `onlineorderflag` `eq` `true`
- **WHEN** `test:aw` runs
- **THEN** it fails and names the case and the entry's `what`

#### Scenario: A dead alternative

- **WHEN** no known answer of `infra-max-memory` takes its alternative with 79
- **THEN** the integration test fails and names the case and the alternative's index

### Requirement: Expected values from hand-written SQL

Each case with a `result_values` or `result_scalar` check SHALL have `cases/<id>.sql`: one hand-written read-only `SELECT` per such check, in check order (depth-first through `any_of`), each ending with `;` at a line end. The integration tests SHALL run each one on its seed (`test:aw` for `adventureworks`) and compare the result with the check's values as the check would. The SQL SHALL NOT be the compiled scripted query.

#### Scenario: A value that the seed does not hold

- **GIVEN** `infra-readings-per-cluster` with `["prod-eu", 708]` and its SQL file
- **WHEN** the integration test runs
- **THEN** it fails and names the case and the check

#### Scenario: Counts match

- **WHEN** a case file has three result checks and its SQL file two statements
- **THEN** the integration test fails

### Requirement: A cited rule for every question

A case whose checks can pass with `status` `clarification`, or `chat_outcome` `clarify` or `message`, SHALL have `rule` `{ id, ...params }`, with an id of design.md "Rules". An offline test SHALL check that the rule's quote is in the system text the case gets, that its params exist in the static schema, and that its mechanical check holds. Each failure names the case and the rule.

#### Scenario: A reading that does not exist

- **GIVEN** `aw-orders-by-status-ambiguous` with `rule` `choice-needed` and the reading `workorder.status`
- **WHEN** the offline test runs
- **THEN** it fails and names the case, `choice-needed` and `workorder.status`

#### Scenario: A thing the schema records

- **GIVEN** `crm-revenue-by-region` with `rule` `not-recorded` and the word `stage`
- **WHEN** the offline test runs
- **THEN** it fails, because `leads.stage` contains it

#### Scenario: No rule

- **WHEN** a case accepts `status` `clarification` and has no `rule`
- **THEN** the offline test fails and names the case

### Requirement: Lints of the checks

An offline test SHALL run the lints `filter-value`, `no-failed`, `null-group` and `excluded-values` of design.md "Lints" over every case that is not `offlineOnly`, and fail on each finding, naming the case, the lint and the check. A case MAY silence a lint with `"lintOk": { "<lint>": "<reason>" }`. An entry that silences no finding SHALL itself be a finding.

#### Scenario: Each lint fires

- **WHEN** the lints run on a copy of a case changed in turn to have a `filter_on` without `value`, a `status_in` with `failed`, and a `result_values` with a `null` key and no variant without it
- **THEN** each copy gives exactly its finding, and the cases of the set give none

#### Scenario: A stale reason

- **WHEN** a case has `lintOk` `{ "null-group": "..." }` and no `null` key
- **THEN** the test fails and names the case and `null-group`

### Requirement: Lints against the schema

The same test SHALL run the lints `one-value-dimension`, `category-word` and `join-depth` of design.md "Lints" against the static schema of each case's dataset, with the same `lintOk` rule. `join-depth` SHALL use `MAX_JOIN_DEPTH` of `@paneloom/catalog`. The cases of design.md "Lints" that carry `lintOk` SHALL have exactly those entries.

#### Scenario: A prompt word that is a value

- **WHEN** `ent-web-orders-per-month` has no check that holds `web`
- **THEN** the test fails with `category-word` and `web_orders.channel`

#### Scenario: One value

- **WHEN** an alternative of `aw-orders-by-status-ambiguous` groups by `salesorderheader.status` and the case has no `lintOk` for `one-value-dimension`
- **THEN** the test fails, and with the reason of design.md it passes

#### Scenario: Too deep to pass

- **WHEN** a case requires `uses_join` `productcategory` from base `salesorderdetail`
- **THEN** the test fails with `join-depth`, since the shortest path has 4 steps
