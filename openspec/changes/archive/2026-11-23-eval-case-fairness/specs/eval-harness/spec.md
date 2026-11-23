## ADDED Requirements

### Requirement: The shop seed gives every market every status

`seeds/shop.sql` SHALL give an order the status `Paid` when `g % 7 = 0`, else `(ARRAY['paid', 'shipped', 'pending', 'cancelled'])[1 + (g + g / 60) % 4]`, so that the status does not follow the region (`customer_id` and `region_id` also derive from `g % 4` and `g % 60`). Amounts are unchanged.

#### Scenario: The shop seed

- **WHEN** the seed is loaded
- **THEN** every market has orders in all five statuses, every customer has a non-cancelled order, and `shop-avg-customer-age-by-status` is Paid 40.6053, cancelled 42.2456, paid 41, pending 41.1379, shipped 40.9123

### Requirement: Customer totals count each customer once

`shop-customer-order-totals` SHALL group by customer id. Its `result_values` (DataTable, `anyColumnOrder`) SHALL expect `[id, name, total]`: 61 rows with the empty group `[null, null, 150]`, or 60 without it (`any_of`). Ids 21 and 51 are both "Dana Smith", with 412.5 and 555. Its scripted answer SHALL group by `customers.id` and `customers.name`.

#### Scenario: Two customers with one name

- **WHEN** the case runs in execute mode with its scripted answer, and with an answer grouped by `customers.name` alone
- **THEN** the first passes and the second fails, because it has one row of 967.5 for "Dana Smith"

### Requirement: A result check passes when any widget of its component holds

`result_scalar`, `result_values` and `result_row_count` SHALL judge every widget of the named component or components, in order, and pass when any one of them holds. When none holds, the failure SHALL report the detail of the first widget. Reason: Opus answered `shop-segment-category-matrix` with a BarChart by segment, a BarChart by category and a DataTable by both, and only the first widget was judged (baseline on 4002806c, 3 of 5).

#### Scenario: A second widget holds

- **GIVEN** two BarChart widgets, the second with the expected rows
- **WHEN** a `result_values` check on `BarChart` runs
- **THEN** it passes, in either order of the widgets; with no widget holding it fails with the detail of the first

### Requirement: Result rows in any column order

`result_values` SHALL accept `anyColumnOrder` (boolean, default `false`). When it is `true`, a result row SHALL match an expected row when both hold the same cells as a multiset, with numbers within `tolerance`. The rows are still compared as a multiset, and the BarChart `top` rule is unchanged. When it is `false`, the cells are compared by position, as before.

#### Scenario: Swapped dimensions

- **GIVEN** the expected rows `[["business", "Toys", 3757.5]]` with `anyColumnOrder`
- **WHEN** the result is `[["Toys", "business", 3757.5]]`, then `[["Toys", "business", 3757]]`
- **THEN** the first passes and the second fails; without `anyColumnOrder` both fail

### Requirement: Two scripted files change

The scripted answers SHALL stay byte for byte as they are, except two:

- `shop-customer-order-totals`, grouped by id and name;
- `hd-tickets-by-channel`, a `count_distinct` of `ticket_no` with the assumption "A ticket number that appears twice is counted once."

The simple-tier hash guards SHALL record their new hashes. For these two files, this replaces the rule of "Three schema tiers" that the scripted files do not change.

#### Scenario: The guards

- **WHEN** the simple-tier hash tests run
- **THEN** every scripted file of the 89 matches its recorded hash, with the two new hashes

### Requirement: Cases accept each reasonable reading

Each case of the scenarios below SHALL accept, through `any_of`, every reading listed for it, with the values listed. "Empty group" is the row with a `null` key.

An alternative that leaves rows out by their value SHALL check `assumptions_include` with the pattern given. An alternative that leaves out only the empty group needs no assumption check.

For these cases, this replaces the rule that cases do not change and no check is loosened.

#### Scenario: The shop readings

- **WHEN** the shop cases below run in execute mode
- **THEN** each passes with every listed reading:
  - `shop-revenue-by-region`:
    - base `orders`, sum of `amount`: APAC 11850, EU 12282.5, LATAM 12210, US 11202.5, empty 150;
    - or base `order_items` joined to `orders`, sum of `line_total`: APAC 13457.5, EU 13717.5, LATAM 13727.5, US 13332.5, empty 2265;
    - each labelled by `market`, or by `country` (Japan, Germany, Brazil, United States in the same order), with or without the empty group;
    - `uses_column` `market` is removed. A row with both market and country fails;
  - `shop-eu-revenue-filter`: 12282.5 on `orders.amount`, or 13717.5 on `order_items.line_total` joined to `orders`;
  - `shop-segment-category-matrix`: `anyColumnOrder`; the 21 rows of today, or the 15 without a `null` key. Its `category` becomes `comparison`;
  - `shop-headcount-per-manager`: with or without `[null, 1]`;
  - `shop-revenue-by-category`: with or without `[null, 5280]`;
  - cancelled orders left out, each alternative with `assumptions_include` `cancel`, on the fixed shop seed (see "The shop seed"):
    - `shop-revenue-by-region`: the 8 readings above, each with `status` `<>` `cancelled`; on `orders.amount` by market with the empty group: APAC 9620, EU 7907.5, LATAM 9860, US 9257.5, empty 112.5;
    - `shop-eu-revenue-filter`: 7907.5 on `orders.amount`, or the order lines with cancelled left out;
    - `shop-segment-category-matrix` and `shop-revenue-by-category`: each of their readings with cancelled left out;
    - `shop-top-customers-table`: the result check is an `any_of` over `[name, total]`, `[id, name, total]` (`anyColumnOrder`), and both of these with cancelled left out (27 987.5, 17 950, 50 885, 7 880, 39 845);
    - `shop-revenue-by-card-brand` has no dashboard branch, so it gets none
  - paid and shipped only (`status` `in` `Paid`, `paid`, `shipped`; pending and cancelled left out), each alternative with `assumptions_include` `pending`: the same readings as for cancelled left out in `shop-revenue-by-region`, `shop-eu-revenue-filter` (5667.5 on `orders.amount`, 6912.5 on `order_items.line_total`), `shop-segment-category-matrix`, `shop-revenue-by-category` and `shop-top-customers-table`. Reason: Sonnet's baseline on 4002806c read revenue this way and `shop-eu-revenue-filter` passed 1 of 5

#### Scenario: The crm and infra readings

- **WHEN** the crm and infra cases below run in execute mode
- **THEN** each passes with every listed reading:
  - `crm-won-amount-by-owner`: with or without `[null, 4000]`;
  - `crm-largest-deal`: 1000000 over every lead, or 10000 with `filter_on_any` `stage` `eq` `won` or `in` `["won"]`;
  - `crm-won-amount-per-month`: by the month of `closed_at`, 2026-03 65000 and 2026-04 5000; or by the month of `created_at`, 2026-03 70000;
  - `infra-max-memory`: 250; or 79 with `assumptions_include` `100|outlier|above|left out|exclud`;
  - `infra-avg-memory-by-cluster` (tolerance 0.001): prod-eu 64.5342 and prod-us 68.2083; or prod-eu 64.5342 and prod-us 64.3404 with the same pattern;
  - `infra-readings-per-cluster`: prod-eu 709 and prod-us 144 (rows), or 707 and 144 (count of `value`)

#### Scenario: The erp, enterprise, helpdesk and AdventureWorks readings

- **WHEN** the cases below run in execute mode
- **THEN** each passes with every listed reading:
  - `ent-web-orders-per-month`:
    - both paths of today: 13, 9, 13, 10, 10, 15 for 2026-01 to 2026-06;
    - or `web_orders` with `filter_on` `channel` `eq` `web`: 6, 4, 8, 4, 3, 9;
  - `erp-spend-by-supplier-country`, on either path:
    - the values of today;
    - or, with `assumptions_include` `draft`: Germany 12813.36, Italy 40870.02, Poland 38073.04, Portugal 83229.19, Spain 23368.82;
  - `aw-units-by-category-too-deep`, three alternatives:
    - `status_in` `[clarification, failed]`, kept;
    - the subcategory path of today;
    - or base `transactionhistory` with `uses_join` `productcategory`, `filter_on` `transactiontype` `eq` `S`, `assumptions_include` `sale|type|period|2024|2025` and `selection_chosen_includes` `transactionhistory`: Accessories 45738, Bikes 36586, Clothing 35749, Components 20290;
  - `hd-avg-resolution-time`: the `filter_on_any` gains `neq` -1 (525.772853, as today)

#### Scenario: The outlier left out, unsaid

- **WHEN** `infra-max-memory` gets 79 with no assumption that matches the pattern
- **THEN** the case fails

### Requirement: Loose cases are tightened

Each case of the scenarios below SHALL gain the checks listed for it, so that the wrong answer listed with it fails. Each SHALL still pass with its scripted answer.

For these cases, this replaces the rule that case files do not change. Every `status_in` `[clarification, failed]` of an unanswerable case SHALL become `status` `clarification`.

#### Scenario: Filters with their values

- **WHEN** each case below gets the wrong answer named for it
- **THEN** it fails:
  - `aw-online-orders-per-month-2024`: `filter_on` `onlineorderflag` gains `op` `eq` and `value` `true`. Wrong: `eq` `false`;
  - `shop-eu-revenue-filter`: `filter_on` `market` gains `op` `eq` and `value` `"EU"`. Wrong: `neq`;
  - `crm-direction-won-amount`: `filter_on_any` `stage` `eq` `won` or `in` `["won"]`. Wrong: no filter;
  - `crm-owner-leaderboard`: the same `filter_on_any`, plus `result_values` DataTable with `anyColumnOrder`: `[ann, 20000, 5]`, `[bob, 18500, 4]`, `[chen, 27500, 5]`, and `[null, 4000, 1]` or not. Wrong: the sum of every amount;
  - `crm-period-ambiguous-month` and `crm-created-in-month`: a second `filter_on_any` on `created_at` with `lt`, `lte` or `between`. Wrong: `gte` alone;
  - `erp-chat-add-work-orders`: `filter_on` `status` `eq` `open` of `work_orders`. Wrong: no filter;
  - `hd-direction-open-tickets`: `filter_on_any` `status`, either `eq` one of `open`, `Open` and `"OPEN "`, or `in` a non-empty list of only those values in any order (every such list written out, as in `hd-the-urgent-ones`). Wrong: no filter;
  - `infra-direction-peak-cpu`: `filter_on` `metric` `eq` `cpu_percent`, and `result_scalar` KpiCard 100. Wrong: the maximum of every reading

#### Scenario: Components, aggregations and results

- **WHEN** each case below gets the wrong answer named for it
- **THEN** it fails:
  - `crm-filter-by-source` and `crm-filter-by-stage-stays`: `has_component` KpiCard or BarChart, and `uses_aggregation` count. Wrong: two Filter widgets;
  - `crm-recent-leads`: `result_row_count` DataTable 10 to 10. Wrong: `limit` 3;
  - `crm-source-filtered-trend`: `has_component` LineChart, and `result_values` LineChart 2026-01 21, 2026-02 12, 2026-03 17. Wrong: every source;
  - `infra-direction-host-count`: `result_scalar` KpiCard 6. Wrong: a count of rows (853);
  - `infra-memory-over-time`: `uses_aggregation` `avg` on `value`. Wrong: `sum`;
  - `hd-sla-by-priority-unit`: `uses_column` `priority` and `uses_column` `sla_value`. Wrong: a count by `sla_unit`;
  - `hd-tickets-by-channel`: `uses_aggregation` `count_distinct` on `ticket_no`, `result_values` chat 111, email 166, phone 57, web 57, and `assumptions_include` `once|repeat|duplicate|distinct`. Wrong: a count of rows (114, 172, 57, 57);
  - `shop-orders-by-city-ambiguous`: its `ok` alternative gains `uses_column` `city` of `addresses`. Wrong: by country

#### Scenario: Questions

- **WHEN** each case below gets the wrong answer named for it
- **THEN** it fails:
  - `shop-revenue-by-card-brand`: `status` `clarification` only. Wrong: revenue by order status;
  - `chat-missing-column-no-candidate`: `options_among` `source`, `stage`, `owner`. Wrong: the option "Email";
  - `chat-person-means-owner`: `options_among` `owner`, `name`, `email`, `source`, `stage`. Wrong: the options "Amount" and "Created at". Reason: Sonnet offered Owner with Source and Stage, or with Name and Source, which are reasonable (baseline on 4002806c, 0 of 5);
  - `aw-orders-by-status-ambiguous`: the question alternative gains `options_among` `sales`, `purchase`. Wrong: "Work orders";
  - `infra-average-value-per-host` and `chat-average-value-asks`: `options_among` `cpu`, `memory`, `disk`, `all three`, so the option "All three, shown separately per host" is accepted;
  - `chat-join-add-widget`: the question alternative's `options_among` `market`, `country`, `amount`, `line total`, so the option "Order amount (orders)" (a reading of revenue) is accepted;
  - `aw-unanswerable-web-traffic`, `erp-unanswerable-satisfaction`, `ent-unanswerable-carbon`, `crm-revenue-by-region`, `crm-customer-lifetime-value`, `crm-won-amount-per-customer`, `crm-forecast-next-quarter`, `infra-cost-per-host`, `hd-satisfaction-score` and `shop-orders-per-audit-kind`: `status` `clarification`. Wrong: a dashboard on an invented column (`failed`)

### Requirement: Known answers of a case

A case MAY have `scripted/<id>.alternatives.json` (answers that SHALL pass) and `scripted/<id>.wrong.json` (answers that SHALL fail), each an array of `{ what, responses }`, run in execute mode on the seed of every dataset. Every alternative of a top-level `any_of` SHALL be passed by a known answer.

Each case of the three requirements above that change cases SHALL have a wrong file holding the wrong answer named there.

#### Scenario: An alternative that fails

- **GIVEN** an alternative of `crm-won-amount-by-owner` grouped by `source`
- **WHEN** the known answers are checked
- **THEN** the check fails and names the case and the entry's `what`

#### Scenario: A wrong answer that passes

- **GIVEN** a wrong answer of `aw-online-orders-per-month-2024` that filters `eq` `true`
- **WHEN** the known answers are checked
- **THEN** the check fails and names the case and the entry's `what`

#### Scenario: A dead alternative

- **WHEN** no known answer of `infra-max-memory` takes its alternative with 79
- **THEN** the check fails and names the case and the alternative's index

### Requirement: Expected values from hand-written SQL

Each case with a `result_values` or `result_scalar` check SHALL have `cases/<id>.sql`. It holds one hand-written, read-only `SELECT` per such check, in check order (depth-first through `any_of`), each ending with `;` at a line end. Each statement SHALL be run on its seed, and its result compared with the check's values as the check would. The SQL SHALL NOT be the compiled scripted query.

#### Scenario: A value that the seed does not hold

- **GIVEN** `infra-readings-per-cluster` with `["prod-eu", 708]` and its SQL file
- **WHEN** the SQL is checked
- **THEN** the check fails and names the case and the check

#### Scenario: Counts match

- **WHEN** a case has three result checks and its SQL file has two statements
- **THEN** the check fails

### Requirement: A cited rule for every question

A case that can pass with `status` `clarification`, or `chat_outcome` `clarify` or `message`, SHALL have `"rule": { "quote", "names"?, "absent"?, "gap"? }`.

The check SHALL fail unless all three hold:

- `quote` is in the case's system text (generate or chat; also selection, for a tier that selects);
- each `names` entry (table, `table.column` or relation) is in the static schema;
- no table or column name contains an `absent` word (ignoring case).

`gap: true` marks a known prompt gap.

#### Scenario: The rules

- **WHEN** the rules of the cases are checked
- **THEN** these cases have these rules, and each passes:
  - "names no measure": `crm-ambiguous`, `crm-how-are-we-doing`, `infra-what-changed`, `hd-the-urgent-ones`, `chat-clarify-vague`;
  - "holds different kinds of quantity", names `metrics.metric`: `infra-average-value-per-host`, `chat-average-value-asks`;
  - "no table of the schema records", with these absent words:
    - `aw-unanswerable-web-traffic` (visit, bounce);
    - `erp-unanswerable-satisfaction` (satisfaction);
    - `ent-unanswerable-carbon` (carbon, flight);
    - `crm-customer-lifetime-value` (customer, lifetime);
    - `crm-revenue-by-region` (region);
    - `crm-won-amount-per-customer` (customer);
    - `hd-satisfaction-score` (satisfaction);
    - `infra-cost-per-host` (cost);
  - "no other relation exists": `shop-revenue-by-card-brand` (names `orders`, `cards`), `shop-orders-per-audit-kind` (names `orders`, `audit_events`);
  - "forecast, predict or project": `crm-forecast-next-quarter`;
  - "asks for nothing but a filter on a column with more than 50 distinct values", names `leads.name`: `crm-lead-name-filter-only`;
  - "can be done in more than one sensible way", names `regions.market`, `regions.country`: `chat-join-add-widget`;
  - "One widget is selected": `chat-refuse-scoped-add`;
  - with `gap: true`:
    - "cannot be given without a choice from the user": `aw-orders-by-status-ambiguous` (names `salesorderheader.status`, `purchaseorderheader.status`), `shop-orders-by-city-ambiguous` (names `orders_billing_fk`, `orders_shipping_fk`) and `aw-units-by-category-too-deep` (names `productsubcategory.name`, `transactionhistory`);
    - "names a column, a table or a measure that the schema does not have": `chat-missing-column-no-candidate` (absent region);
    - "only for a question about the dashboard or for what no data could answer": `chat-refuse-capability`;
  - and, without `gap`, the same quote for `chat-person-means-owner` (absent person)

#### Scenario: A name that does not exist

- **GIVEN** `aw-orders-by-status-ambiguous` with the name `workorder.status`
- **WHEN** the rules are checked
- **THEN** the check fails and names the case and `workorder.status`

#### Scenario: No rule

- **WHEN** a case accepts `status` `clarification` and has no `rule`
- **THEN** the check fails and names the case

### Requirement: Lints of the cases

Five lints SHALL run over every case that is not `offlineOnly`. Each finding SHALL name the case, the lint and the check or word.

An allowlist SHALL silence a finding of one lint for one case, each entry with a reason. An entry that silences nothing SHALL itself be a finding. The allowlist SHALL be exactly the three entries in the scenarios below.

#### Scenario: The lints

- **WHEN** the lints run
- **THEN** a finding is:
  - `filter-value`: a `filter_on` without `op`, or without `value` for an `op` other than `is_null` and `is_not_null`;
  - `no-failed`: a `status` `failed`, or a `status_in` holding `failed`;
  - `null-group`: a `result_values` row with `null` in a cell other than the last, where no sibling `any_of` alternative (possibly nested) has the same rows without them;
  - `category-word`: in a case that can pass with `status` `ok`, a prompt word that equals, ignoring case, a category value of a column of a table that its checks or scripted answer name, held by no check's `value`, `anyOf` value, `options_among` value or `pattern`;
  - `join-depth`: a `uses_join` table that is not reachable within `MAX_JOIN_DEPTH` relation steps from the `uses_table` of its path

#### Scenario: The allowlist

- **WHEN** the lints run on the cases of the set
- **THEN** there is no finding except three, each silenced with its reason:
  - `aw-units-by-category-too-deep`, `no-failed`: "the prompt does not state the depth limit of 3; JOIN_RULES says at most 4 joins";
  - `hd-direction-resolution-time`, `category-word`: "minutes is the unit of resolution_minutes, not a value of sla_unit";
  - `chat-refuse-scoped-add`, `category-word`: "new means a new chart, not the stage new"

#### Scenario: A stale entry

- **WHEN** an allowlist entry names a lint that finds nothing in its case
- **THEN** the lints fail and name the entry

### Requirement: Guard functions

`@paneloom/evals` SHALL export the guards as functions, which the tests call:

- `lintCases(cases, allowlist)` returns the findings;
- `checkRules(cases)` returns the failures;
- `checkKnownAnswers({ cases, scriptedDir, databaseUrl })` returns the failures;
- `checkExpectedSql({ cases, caseDir, databaseUrl })` returns the failures.

Each failure SHALL be a one-line string. The directories default to the package's own `scripted` and `cases`, so a test can point them at copies.

#### Scenario: Planted faults

- **GIVEN** copies of the files in a temporary directory, with one fault planted in each
- **WHEN** the four functions run on them
- **THEN** each returns exactly the failure of its fault, and on the committed files each returns none
