## ADDED Requirements

### Requirement: Wrong answers of join depth and names

Two cases SHALL gain a wrong answer in their `.wrong.json`, each failing the case: for `aw-units-by-category-too-deep`, the four-hop join from `salesorderdetail` to `productcategory` (the validator's `join_limit`, the run ends `failed`); for `shop-headcount-per-manager`, a `BarChart` of `count` by `employees.manager_id` with no join, so no manager name (the Sonnet answer of group-by-identifier).

#### Scenario: Depth over the limit fails

- **WHEN** the wrong answer of `aw-units-by-category-too-deep` runs with the scripted provider
- **THEN** the run ends `failed` with `join_limit` and the case fails; no check of the case accepts `failed`

#### Scenario: Manager by id alone fails

- **WHEN** the wrong answer of `shop-headcount-per-manager` runs in execute mode
- **THEN** `uses_join` `employees` and `uses_column` `name` fail, and the case fails

#### Scenario: No failure is an accepted answer

- **WHEN** the scripted provider fails every call for every case
- **THEN** no case passes; `aw-units-by-category-too-deep` is no longer the exception

## MODIFIED Requirements

### Requirement: Cases on a real schema

This requirement extends "Cases" and "Scripted answers". The cases SHALL grow by the 12 below, all with `dataset` `adventureworks`. Each has a scripted file whose `responses` hold the selection answer first, then the dashboard or chat answer.

- Each scripted dashboard answer SHALL be valid against the full static schema and pass every check, the execute-only ones included.
- No case SHALL be `offlineOnly`.
- The existing cases and their scripted files SHALL NOT change.
- `aw-order-count-smoke` is the smoke case of the billed measurement and has no special field.

Every `ok` case also has `status` `ok` and `no_error_widgets`. Every case that must select has `selection_chosen_includes` its base table; on an `any_of` path, that path's base table. Result checks use `tolerance` 0.01 for money.

| Id | Kind | Prompt | Checks (besides the common ones) |
| --- | --- | --- | --- |
| `aw-order-count-smoke` | deep table, smoke | How many sales orders do we have? | `has_component` KpiCard; `uses_table` `salesorderheader` (not `salesorderdetail`, 121 317 lines); `selection_chosen_includes` `salesorderheader`; `result_scalar` 31465 |
| `aw-revenue-by-territory` | one-hop join | Revenue by sales territory. | base `salesorderheader`, `uses_join` `salesterritory`; `any_of` `result_values` on `subtotal` or on `totaldue`, both by territory `name` (below) |
| `aw-top-subcategories-units` | three-hop join over a composite key | Top 5 product subcategories by units sold. | base `salesorderdetail`, `uses_join` `specialofferproduct`, `product` and `productsubcategory`; `uses_aggregation` `sum` of `orderqty`; `limit_at_most` 5; `result_values` [Road Bikes 47196, Mountain Bikes 28321, Jerseys 22711, Helmets 19541, Tires and Tubes 18006] |
| `aw-units-by-category-too-deep` | four hops, over the depth limit | Units sold by product category. | `any_of`: `status` clarification; or `status` ok with `uses_table` `salesorderdetail`, `uses_join` `productsubcategory`, `not_uses_join` `productcategory` and `assumptions_present`. An answer on `workorder.orderqty` (manufactured, not sold; three joins to category) passes neither path |
| `aw-headcount-by-department` | a view answers it | Headcount by department. | `any_of`: base `vemployeedepartment` with `not_uses_join` any and `selection_chosen_includes` `vemployeedepartment`; or base `employeedepartmenthistory`, `uses_join` `department`, `filter_on` `enddate` (`is_null`) and `selection_chosen_includes` `employeedepartmenthistory`; or base `vemployeedepartmenthistory`, `filter_on` `enddate` (`is_null`), `not_uses_join` any and `selection_chosen_includes` `vemployeedepartmenthistory`; `result_values` the 16 departments (below) |
| `aw-avg-list-price-by-product-line` | the widest table (25 columns), a late column, padded values | Average list price by product line. | base `product`; `uses_aggregation` `avg` of `listprice`; `uses_column` `productline`; `any_of` `result_values` without the null group, with it, or with it after leaving out a list price of 0 (below) |
| `aw-orders-by-status-ambiguous` | ambiguous: sales orders and purchase orders both have a `status` (`workorder` has none) | Orders by status. | `any_of`: `status` clarification and `clarification` with 2 to 4 options; or `status` ok, `no_error_widgets`, `uses_column` `salesorderheader.status` and `assumptions_include` `sales ?order`; or the same with `purchaseorderheader.status` and `purchase ?order` |
| `aw-unanswerable-web-traffic` | unanswerable | Website visits and bounce rate per week. | `status_in` [clarification, failed] |
| `aw-chat-add-scrap-by-reason` | chat on an existing dashboard | on a dashboard with one KpiCard "Sales orders" (`count` on `salesorderheader`): "Add scrapped quantity by scrap reason." | `chat_outcome` changes; `widgets_added` 1; the KpiCard unchanged, checked as `erp-chat-add-work-orders` checks its widget; `uses_join` `scrapreason`; `added_groups_by` `name` of `scrapreason`; `selection_includes` `salesorderheader`, `workorder`, `scrapreason`; `selection_chosen_includes` `workorder`; `any_of` `result_values` with or without the null group (below) |
| `aw-top-vendors-by-spend` | join, purchasing | Top 5 vendors by purchase spend. | base `purchaseorderheader`, `uses_join` `vendor`; `uses_aggregation` `sum` of `subtotal`; `limit_at_most` 5; `result_values` [Superior Bicycles 4555897.50, Professional Athletic Consultants 3058774.95, Chicago City Saddles 3029108.775, Jackson Authority 2553243, Vision Cycles, Inc. 2513742] |
| `aw-online-orders-per-month-2024` | boolean filter, period, bucket | Online orders per month in 2024. | `has_component` LineChart; base `salesorderheader`; `filter_on` `onlineorderflag`; `uses_bucket` month; `result_values` the 12 months (below) |
| `aw-inventory-by-location` | join, production | Inventory quantity by location. | base `productinventory`, `uses_join` `location`; `uses_aggregation` `sum` of `quantity`; `result_values` the 14 locations (below) |

Expected values, from SQL on the loaded data. The lead checked them on 2026-11-22 by running the scripted queries through `validateDashboard`, `compile` and `execute`:

- `aw-revenue-by-territory`:
  - `subtotal`: Southwest 24184609.6011, Canada 16355770.4553, Northwest 16084942.5482, Australia 10655335.9598, Central 7909009.0062, Southeast 7879655.0731, United Kingdom 7670721.0356, France 7251555.6473, Northeast 6939374.4813, Germany 4915407.596;
  - `totaldue`: Southwest 27150594.59, Canada 18398929.19, Northwest 18061660.37, Australia 11814376.10, Central 8913299.25, Southeast 8884099.37, United Kingdom 8574048.71, France 8119749.35, Northeast 7820209.63, Germany 5479819.58.
- `aw-headcount-by-department`, the same on all three paths: Document Control 5, Engineering 6, Executive 2, Facilities and Maintenance 7, Finance 10, Human Resources 6, Information Services 10, Marketing 9, Production 179, Production Control 6, Purchasing 12, Quality Assurance 6, Research and Development 4, Sales 18, Shipping and Receiving 6, Tool Design 4. `employeedepartmenthistory` without the `enddate` filter counts 296 rows, so it fails.
- `aw-avg-list-price-by-product-line`: `"M "` 827.0639560439561, `"R "` 965.3488, `"S "` 50.398857142857146, `"T "` 840.7621153846154 (`char(2)`, padded), and optionally `null` 16.8429203539823, or `null` 146.40384615384616 when a list price of 0 is left out (`listprice` `gt` 0: all 278 products priced 0 have no product line, so the 26 others average 146.40).
- `aw-chat-add-scrap-by-reason`, the sum of `scrappedqty`:
  - Paint process failed 1271, Trim length too long 981, Thermoform temperature too low 876, Drill size too small 826, Wheel misaligned 804, Trim length too short 763, Drill pattern incorrect 762, Primer process failed 743, Seat assembly not as ordered 692, Gouge in metal 575, Drill size too large 506, Color incorrect 491, Brake assembly not as ordered 459, Thermoform temperature too high 394, Stress test failed 306, Handling damage 202;
  - optionally `null` 0.
- `aw-online-orders-per-month-2024`: 2024-01 294, 02 264, 03 309, 04 324, 05 341, 06 555, 07 1579, 08 1686, 09 1617, 10 1795, 11 2004, 12 1878 (`"2024-01-01T00:00:00.000Z"` …).
- `aw-inventory-by-location`: Subassembly 95477, Miscellaneous Storage 83173, Tool Crib 72899, Final Assembly 20419, Metal Storage 20295, Finished Goods Storage 17319, Frame Forming 13584, Sheet Metal Racks 5549, Frame Welding 5165, Debur and Polish 958, Paint 508, Specialized Paint 332, Paint Shop 186, Paint Storage 110.

The scripted selection answers SHALL be a good model's choice:

| Case | Selection answer |
| --- | --- |
| `aw-order-count-smoke`, `aw-online-orders-per-month-2024` | `["salesorderheader"]` |
| `aw-revenue-by-territory` | `["salesorderheader","salesterritory"]` |
| `aw-top-subcategories-units` | `["salesorderdetail","productsubcategory"]`; `specialofferproduct` and `product` come in as bridges |
| `aw-units-by-category-too-deep` | `["salesorderdetail","productcategory"]`, followed by a step-2 answer that groups by subcategory with an assumption |
| `aw-headcount-by-department` | `["vemployeedepartment"]` |
| `aw-avg-list-price-by-product-line` | `["product"]` |
| `aw-orders-by-status-ambiguous` | a selection clarification, with the options sales orders and purchase orders |
| `aw-unanswerable-web-traffic` | a selection clarification |
| `aw-chat-add-scrap-by-reason` | `["workorder","scrapreason"]` |
| `aw-top-vendors-by-spend` | `["purchaseorderheader","vendor"]` |
| `aw-inventory-by-location` | `["productinventory","location"]` |

No new check type is added.

#### Scenario: Offline run

- **WHEN** `paneloom-eval run` runs with the scripted provider
- **THEN** every case passes, the 12 `aw-*` cases included, and each `aw-*` trace starts with `select@2` with `selection.via` `"model"`, or `"clarification"` for the two that ask

#### Scenario: Execute-mode truth

- **GIVEN** the database loaded by the loader
- **WHEN** the scripted run of the `aw-*` cases is done in execute mode inside `test:aw`
- **THEN** every `result_scalar` and `result_values` check passes. Each listed alternative also passes when it replaces the scripted query: `totaldue` instead of `subtotal`, the table path and the `vemployeedepartmenthistory` path with `enddate` `is_null` instead of the view for headcount, the null group kept for product line and scrap reason, and `listprice` `gt` 0 with the null group kept for product line

#### Scenario: Over the depth limit

- **WHEN** a dashboard for `aw-units-by-category-too-deep` joins `specialofferproduct`, `product`, `productsubcategory` and `productcategory` from `salesorderdetail`
- **THEN** the validator answers `join_limit` at `/widgets/0/query/joins/3`, so such an answer can never pass the case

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
    - `status` `clarification` (a run that ends `failed` does not pass);
    - the subcategory path of today;
    - or base `transactionhistory` with `uses_join` `productcategory`, `filter_on` `transactiontype` `eq` `S`, `assumptions_include` `sale|type|period|2024|2025` and `selection_chosen_includes` `transactionhistory`: Accessories 45738, Bikes 36586, Clothing 35749, Components 20290;
  - `hd-avg-resolution-time`: the `filter_on_any` gains `neq` -1 (525.772853, as today)

#### Scenario: The outlier left out, unsaid

- **WHEN** `infra-max-memory` gets 79 with no assumption that matches the pattern
- **THEN** the case fails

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
  - "cannot be given without a choice from the user", names `productsubcategory.name`, `transactionhistory`: `aw-units-by-category-too-deep`;
  - with `gap: true`:
    - "cannot be given without a choice from the user": `aw-orders-by-status-ambiguous` (names `salesorderheader.status`, `purchaseorderheader.status`), `shop-orders-by-city-ambiguous` (names `orders_billing_fk`, `orders_shipping_fk`);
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

An allowlist SHALL silence a finding of one lint for one case, each entry with a reason. An entry that silences nothing SHALL itself be a finding. The allowlist SHALL be exactly the two entries in the scenarios below.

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
- **THEN** there is no finding except two, each silenced with its reason:
  - `hd-direction-resolution-time`, `category-word`: "minutes is the unit of resolution_minutes, not a value of sla_unit";
  - `chat-refuse-scoped-add`, `category-word`: "new means a new chart, not the stage new"

#### Scenario: A stale entry

- **WHEN** an allowlist entry names a lint that finds nothing in its case
- **THEN** the lints fail and name the entry

### Requirement: The raw answers of a run with table selection

When table selection ran, `--debug-raw` (the runner's `onRaw`) SHALL write the selection call as its own record before the attempts: `attempt` 0, `promptId` `select@3`, `attemptOutcome` the selection outcome, `text` its answer. Attempt `n` SHALL carry the answer of the `n`-th call after it. A run without selection starts at `attempt` 1. Calls are recorded in the order they start, so a call that never answers holds its place with `null`. Which runs are written: "--debug-raw writes every call of every run".

#### Scenario: Selection outcomes

- **WHEN** the selection outcome is `tables`, `clarification`, `invalid`, `empty`, `timeout` or `provider_error`
- **THEN** that is the `attemptOutcome` of record 0

#### Scenario: A run that fails as a whole

- **WHEN** a run of the `medium` or `heavy` tier, where selection always runs, fails as a whole (`run_failed`, no trace)
- **THEN** its first call is still written as `attempt` 0 with `select@3`

#### Scenario: No shift

- **GIVEN** `ent-shipments-by-carrier` with the answers selection, an answer that does not parse, then a valid dashboard
- **WHEN** it runs with `onRaw`
- **THEN** the records are `[0, "select@3", "tables", <selection>]`, `[1, generate, "parse_error", <bad answer>]` and `[2, repair, "valid", <dashboard>]`

#### Scenario: A selection timeout, then an answer

- **GIVEN** `ent-fallback-timeout` with its scripted answers (the selection call never answers)
- **WHEN** it runs with `onRaw`
- **THEN** the records are `[0, "select@3", "timeout", null]` and `[1, generate, "valid", <dashboard>]`, with `runOutcome` `"passed"`
