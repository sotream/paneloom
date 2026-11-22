## ADDED Requirements

### Requirement: Three schema tiers

This requirement extends "Dataset names", "The runner", "Report fields" and "The command line". The eval set is measured in three schema tiers:

| Tier | Datasets | Size |
| --- | --- | --- |
| `simple` | `crm`, `infra`, `helpdesk`, `shop` | today's seeds; every case fits the budget |
| `medium` | `erp` | 45 tables |
| `heavy` | `enterprise` | 200 tables and 6 views |

`dataset` SHALL be one of `crm`, `infra`, `helpdesk`, `shop`, `erp`, `enterprise`, and the runner SHALL reject any other name with `invalid_case` as before. The runner and CLI behaviour SHALL be:

- `@paneloom/evals` SHALL export `tierOf(dataset)`.
- `summary.byDataset` SHALL include every dataset that has cases, and `summary` SHALL gain `byTier: { simple, medium, heavy }`, each `{ total, passed }`.
- `paneloom-eval run --dataset <name>` (repeatable; combinable with `--case`, a case runs when it matches either) SHALL run only the cases of those datasets.
- `compare` SHALL read a report without `byTier` as having none.

For the `simple` tier, the offline run SHALL show that table selection never runs: no case's trace holds `select@2`, the scripted files of the existing cases are byte for byte unchanged, and the prompt hash test of `prompt-builder` passes unchanged.

#### Scenario: Simple tier unchanged

- **WHEN** `paneloom-eval run --dataset crm --dataset infra --dataset helpdesk --dataset shop` runs with the scripted provider
- **THEN** every one of the existing 89 cases passes, no report case has a `selection` key, and `promptVersions` holds no `select@2`

#### Scenario: One tier

- **WHEN** `paneloom-eval run --dataset enterprise` runs
- **THEN** only the `ent-*` cases run and `summary.byTier` is `{ simple: { total: 0, passed: 0 }, medium: { total: 0, passed: 0 }, heavy: { total: 7, passed: 7 } }`

### Requirement: Generated seeds for the medium and heavy tiers

This requirement extends "Seed datasets", "Static schemas", "Seed loading" and "Static data checks of the seeds".

The `erp` and `enterprise` seeds SHALL be produced by one deterministic generator, `packages/evals/src/generated-seeds.ts`: a fixed-seed PRNG, no clock, no environment input. From one table model it yields:

- the SQL files `seeds/erp.sql` (schema `eval_erp`) and `seeds/enterprise.sql` (schema `eval_enterprise`), written by the script `pnpm --filter @paneloom/evals gen:seeds` and committed;
- `seedSchemas`, `seedCategoryValues`, `seedDistinct` and `seedSignals` for both, from the same model and rows.

A unit test SHALL check that the committed SQL equals the generator's output. The older seed files and their static schemas SHALL be byte for byte unchanged.

`erp` SHALL have 45 tables of 10 to 20 columns, with named foreign keys:

- the target tables `purchase_orders`, `purchase_order_lines`, `suppliers`, `stock_levels`, `warehouses` and `work_orders` come after position 30 of the introspection order;
- there are distractors with similar names, at least `order_templates`, `orders_archive`, `purchase_order_drafts` and `work_order_templates`;
- `ar_invoices` and `customers` come in the first ten.

`enterprise` SHALL have 200 tables under the prefixes `crm_`, `fin_`, `hr_`, `mkt_`, `ops_`, `prj_`, `sup_`, `web_`, `wh_` and `zz_legacy_`:

- 12 tables have 80 to 160 columns, among them `hr_employee_snapshot` with 150 columns whose column 110 is `overtime_hours`;
- five tables have names with `orders` (`orders`, `orders_archive`, `orders_staging`, `sales_orders`, `web_orders`);
- the target tables `web_orders`, `wh_shipments`, `wh_carriers` and `sup_tickets` come after position 150 of the introspection order;
- `crm_accounts` comes in the first 40;
- it also has 6 views, made by the generator in the same SQL file: five curated views over target tables (`rpt_account_revenue (account_id, segment, revenue)` over `crm_accounts` and `fin_invoices`, `rpt_web_order_summary`, `rpt_shipment_carrier`, `rpt_ticket_priority`, and `rpt_employee_headcount (employee_id, department, regular_hours)` over `hr_employee_snapshot`, a near miss that has the department and an hours column but not `overtime_hours`, so the wide-column case has one path) and one distractor view (`rpt_orders_legacy` over `orders_archive`); introspection gives them `kind` `"view"`, and they have no relation.

No column that a case groups or filters on SHALL be named by a word of the personal-data pattern (the rule of the shop seed). Tables that no case reads hold 0 to 3 rows. The rows behind every expected value are in the target tables, and the expected values are fixed by a query on the loaded seed. `loadSeed` and execute mode SHALL accept both.

#### Scenario: Deterministic

- **WHEN** the generator runs twice
- **THEN** the SQL and the static data are byte for byte equal, and equal to the committed files

#### Scenario: The static schema matches the database

- **GIVEN** `erp` and `enterprise` loaded into Postgres and introspected with `relations: true`, `signals: true`, category values and the default redaction
- **WHEN** the result is compared with `seedSchemas`, `seedCategoryValues`, `seedDistinct` and `seedSignals`
- **THEN** they are equal (names, `kind` including the 6 views, logical and native types, nullability, relations by `name`, `from` and `to`, hidden flags, values and checks)

#### Scenario: Sizes

- **WHEN** the static schemas are read
- **THEN** `erp` has 45 tables with 10 to 20 columns each, `enterprise` has 200 tables of which 12 have 80 or more columns, plus the 6 views with `kind` `"view"`, and each target table is at the position given above

#### Scenario: They do not fit

- **WHEN** `buildPrompt` is called with `kind` `"generate"` on `schemaForCase` for each of the two seeds
- **THEN** `stats.tablesOmitted` is above 0 (so selection runs)

### Requirement: Cases for table selection

This requirement extends "Cases" and "Scripted answers". The cases SHALL grow by these thirteen, each with a scripted file whose `responses` holds the selection answer first (a good model's `{"tables": [...]}`, or the entry named below), then the dashboard or chat answer. Each scripted dashboard answer SHALL be valid against the full static schema of its seed and satisfy every check, including the execute-only ones. The 89 existing cases and their scripted files SHALL NOT change. The cases are:

| Id | Kind | Prompt (idea) | Must use, and the key checks |
| --- | --- | --- | --- |
| `erp-open-work-orders` | deep table | how many work orders are open | `work_orders` with a filter on its status; `selection_includes` and `selection_chosen_includes` `work_orders`; `result_scalar` |
| `erp-spend-by-supplier-country` | join | purchase spend by supplier country | either base `purchase_order_lines` with joins `purchase_orders` and `suppliers`, or base `purchase_orders` with join `suppliers` (`any_of`, each with `selection_chosen_includes` its base table; in the seed an order's `total_amount` is the sum of its lines' `line_total`, so both give the same numbers); `result_values` |
| `erp-stock-by-warehouse` | join, two deep tables | stock on hand by warehouse city | base `stock_levels`, join `warehouses`; `selection_chosen_includes` `stock_levels`; `result_values` |
| `erp-chat-add-work-orders` | chat | on a dashboard with one widget on `ar_invoices`: "add open work orders per week" | `chat_outcome` `changes`, `widgets_added` 1, the `ar_invoices` widget unchanged; `selection_includes` `ar_invoices` and `work_orders`; `selection_chosen_includes` `work_orders` |
| `erp-unanswerable-satisfaction` | unanswerable | employee satisfaction scores per team | `status_in` `clarification` or `failed` |
| `erp-fallback-filter` | fallback | open work orders by priority | `offlineOnly`; the selection answer is `{"tables":["no_such_table"]}`; `selection_via` `filter`; `selection_includes` `work_orders`; uses `work_orders` |
| `ent-web-orders-per-month` | deep table, distractors | web shop orders per month | `web_orders` and no other `*orders*` table, or the curated view `rpt_web_order_summary` over it (`any_of` for `uses_table`, `selection_includes` and `selection_chosen_includes`; the view holds every row, so the numbers are the same); `result_values` |
| `ent-shipments-by-carrier` | join | shipments by carrier | base `wh_shipments`, join `wh_carriers`, `selection_chosen_includes` `wh_shipments`; or the curated view `rpt_shipment_carrier` with no join, `selection_chosen_includes` the view (`any_of`; same numbers, checked in execute mode); `result_values` in an `any_of`, on either path: grouped by `carrier_code` (DHL 12, UPS 13, FEDEX 8, DPD 13, GLS 10, TNT 4) or by `carrier_name` (DHL Express 12, UPS 13, FedEx 8, DPD 13, GLS 10, TNT 4) |
| `ent-overtime-by-department` | wide column | average overtime hours by department | `overtime_hours` of `hr_employee_snapshot` (column 110) with `avg`, grouped by `department`; `selection_includes` and `selection_chosen_includes` `hr_employee_snapshot`; no view holds `overtime_hours`, so there is one path; `result_values` |
| `ent-chat-add-tickets-by-priority` | chat | on a dashboard on `crm_accounts`: "add support tickets by priority" | `chat_outcome` `changes`; `added_groups_by` `priority`; `any_of`: `added_groups_by` `priority` of `sup_tickets`, `selection_includes` `crm_accounts` and `sup_tickets` and `selection_chosen_includes` `sup_tickets`, or the same with the curated view `rpt_ticket_priority` |
| `ent-view-account-revenue` | the view is the answer | revenue by account segment | `uses_table` `rpt_account_revenue` (the view), no join; `selection_includes` and `selection_chosen_includes` `rpt_account_revenue`; `result_values` |
| `ent-unanswerable-carbon` | unanswerable | carbon footprint per flight | `status_in` `clarification` or `failed` |
| `ent-fallback-timeout` | fallback | shipments by carrier | `offlineOnly`; the selection entry is `{"selectionTimeout": true}`; `selection_via` `filter`; same checks as `ent-shipments-by-carrier`, and `selection_includes` `wh_shipments` and `wh_carriers` |

An `any_of` SHALL be `skipped`, not `passed`, when the first alternative without a failed check holds a `skipped` check (a result check in static mode), so a result check inside it is counted as skipped as before.

The scripted provider of a case SHALL be able to express a selection timeout. An entry `{"selectionTimeout": true}` in `responses` SHALL make the call wait until it is aborted, so that the selection call's own time limit fires. The offline run SHALL use a lowered selection time limit for that case, so it does not wait 30 seconds.

A case MAY have `"offlineOnly": true`: it tests a failure that only the scripted provider can make (an invalid selection answer, a timeout), which a real model does not produce. The runner SHALL skip such a case, without failing it, when the provider of the run is not `scripted`; it SHALL not count it in `cases` or `summary`, SHALL list its id in `report.skipped` (absent when none) and `toMarkdown` SHALL list it under "Skipped (offline only)". The two fallback cases are `offlineOnly`.

The `erp` generator SHALL make every `purchase_orders.total_amount` equal to the sum of the `line_total` of the order's lines, and every order SHALL have at least one line, so that spend has one truth.

#### Scenario: Offline run

- **WHEN** `paneloom-eval run` runs with the scripted provider
- **THEN** every case passes (102 here; 103 with `chat-join-add-by-market` of `eval-and-parse-fixes`), every new case's trace starts with `select@2`, and the two fallback cases have `selection.via` `"filter"`

#### Scenario: Offline-only cases with a real provider

- **WHEN** the cases run with a provider whose id is not `scripted`
- **THEN** `erp-fallback-filter` and `ent-fallback-timeout` are not run, `report.skipped` is `["erp-fallback-filter", "ent-fallback-timeout"]`, and `summary.total` does not count them

#### Scenario: Execute-mode truth

- **GIVEN** `erp` and `enterprise` loaded
- **WHEN** the scripted run is done in execute mode
- **THEN** every `result_scalar` and `result_values` check of the new cases passes, and an `ent-shipments-by-carrier` answer grouped by `carrier_name` instead of `carrier_code` passes too, on the base tables and on the view

### Requirement: Selection checks and report fields

This requirement extends "Checks" and "Report fields". There SHALL be three new check types:

| type | parameters | passes when |
| --- | --- | --- |
| `selection_includes` | `tables` (array of names) | the result has `selection` and its `tables` (the tables of step 2, with the neighbours, bridges and pinned tables the code adds) hold every name |
| `selection_chosen_includes` | `tables` (array of names) | the result has `selection` and the names the model itself gave in its selection answer hold every name; a selection by the filter or by order has no such names, so it fails |
| `selection_via` | `equals` (string or array of strings) | the result has `selection` and its `via` is `equals` or one of it |

A result without `selection` fails all three. The names of `selection_chosen_includes` SHALL come from the eval runner: it keeps the text of the selection call (the first call of a run with selection) and reads it with `parseSelection` against the case's schema; the product's trace keeps counts only and SHALL NOT gain the names. `selection_includes` stays: it says whether step 2 could answer, `selection_chosen_includes` whether the model found the table itself. A case uses `selection_chosen_includes` for the table the model must find (the base table of the answer; a joined table may be a neighbour the code adds), never for a pinned table of a chat dashboard. A report case whose runs used selection SHALL gain `selection`:

```
{ runs, via: { model, filter, order, clarification },
  catalogChars, catalogTokensEst, step2Chars,
  medianSelectionMs?, maxSelectionMs?, selectionTokens }
```

- `catalogChars` is the selection prompt's `stats.chars`, the same for every run of the case.
- `catalogTokensEst` is `ceil(catalogChars / 3)`.
- `step2Chars` is the largest `promptChars` of its attempts.
- The two durations are present only when not deterministic.
- `selectionTokens` is input and output summed over the runs.

The case's `tokens` SHALL include the selection tokens. `summary.byTier` (above) SHALL hold, for `medium` and `heavy`, also `maxCatalogChars`, `maxCatalogTokensEst` and, when not deterministic, `medianSelectionMs`. `toMarkdown` SHALL add one line per tier that has cases: `Tier <name>: <passed>/<total>, catalog up to <chars> chars (~<tokens> tokens of 8192)`. No table name, prompt text or answer SHALL be in a report.

#### Scenario: Checks

- **WHEN** a result has `selection` `{ via: "filter", tables: ["wh_shipments", "wh_carriers"], total: 200 }`
- **THEN** `selection_includes` `["wh_carriers"]` passes, `selection_via` `"model"` fails, and `selection_via` `["model", "filter"]` passes

#### Scenario: The model's own choice

- **GIVEN** `ent-shipments-by-carrier` whose selection answer is `{"tables":["wh_carriers"]}`, so that step 2 also holds `wh_shipments` as a neighbour
- **WHEN** the run is checked
- **THEN** `selection_includes` `["wh_shipments", "wh_carriers"]` passes and `selection_chosen_includes` `["wh_shipments"]` fails

#### Scenario: Within the local context

- **WHEN** the offline run of the `heavy` tier is reported
- **THEN** `byTier.heavy.maxCatalogTokensEst + 256` is at most 8192

#### Scenario: Deterministic report

- **WHEN** the scripted run is done twice
- **THEN** the two reports are byte-identical and have no `medianSelectionMs`
