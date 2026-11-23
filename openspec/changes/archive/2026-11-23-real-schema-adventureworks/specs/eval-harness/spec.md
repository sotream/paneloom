## MODIFIED Requirements

### Requirement: Three schema tiers

This requirement extends "Dataset names", "The runner", "Report fields" and "The command line". The eval set is measured in four schema tiers (the heading keeps its name):

| Tier | Datasets | Size |
| --- | --- | --- |
| `simple` | `crm`, `infra`, `helpdesk`, `shop` | today's seeds; every case fits the budget (with the rules of `prompt-rules-mixed-value-and-entities`, because the budget is 24 000 characters) |
| `medium` | `erp` | 45 tables |
| `heavy` | `enterprise` | 200 tables and 6 views |
| `real` | `adventureworks` | AdventureWorks for PostgreSQL, downloaded at test time: 68 tables, 19 views and 2 materialized views, in one schema |

`dataset` SHALL be one of `crm`, `infra`, `helpdesk`, `shop`, `erp`, `enterprise`, `adventureworks`, and the runner SHALL reject any other name with `invalid_case` as before. The runner and CLI behaviour SHALL be:

- `@paneloom/evals` SHALL export `tierOf(dataset)`.
- `summary.byDataset` SHALL include every dataset that has cases, and `summary` SHALL gain `byTier: { simple, medium, heavy, real }`, each `{ total, passed }`.
- `paneloom-eval run --dataset <name>` (repeatable; combinable with `--case`, a case runs when it matches either) SHALL run only the cases of those datasets.
- `compare` SHALL read a report without `byTier` as having none, and a `byTier` without `real` as `real` `{ total: 0, passed: 0 }`.

For the `simple` tier, the offline run SHALL show that table selection never runs. The conditions are:

- no case's trace holds `select@2`;
- the scripted files of the existing cases are byte for byte unchanged;
- the prompt hash test of `prompt-builder` passes with its recorded hashes (after the lines of `prompt-rules-mixed-value-and-entities` are removed, as "Prompt versions of the question and widget rules" says).

The cases that `prompt-rules-mixed-value-and-entities` adds to the tier (`chat-average-value-asks`, `crm-won-amount-per-customer`) do not select either.

#### Scenario: Simple tier unchanged

- **WHEN** `paneloom-eval run --dataset crm --dataset infra --dataset helpdesk --dataset shop` runs with the scripted provider
- **THEN** every one of the existing 89 cases passes, no report case has a `selection` key, and `promptVersions` holds no `select@2`

#### Scenario: One tier

- **WHEN** `paneloom-eval run --dataset enterprise` runs
- **THEN** only the `ent-*` cases run and `summary.byTier` is `{ simple: { total: 0, passed: 0 }, medium: { total: 0, passed: 0 }, heavy: { total: 7, passed: 7 }, real: { total: 0, passed: 0 } }`

#### Scenario: The real tier offline

- **WHEN** `paneloom-eval run --dataset adventureworks` runs with the scripted provider and no database
- **THEN** only the 12 `aw-*` cases run, all pass with their result checks `skipped`, `summary.byTier.real` is `{ total: 12, passed: 12, … }`, and every case's trace starts with `select@2`

#### Scenario: An older report

- **WHEN** `compare` reads a report whose `byTier` has no `real`
- **THEN** it reads `real` as `{ total: 0, passed: 0 }` and does not fail

## ADDED Requirements

### Requirement: The AdventureWorks dataset

This requirement extends "Seed datasets", "Static schemas", "Seed loading" and "Selection checks and report fields". The `adventureworks` dataset SHALL be the OLTP part of AdventureWorks in its PostgreSQL port. It SHALL NOT be committed: neither the CSV data nor the port's `install.sql` is in the repository. The loader `packages/evals/scripts/adventureworks.mjs` SHALL download both at test time.

**Pins.** The loader SHALL hold one constant with the two pins:

- `install.sql` from `https://raw.githubusercontent.com/lorint/AdventureWorks-for-Postgres/b474991f0df1c4bf55ca4735eb0254ca0709eed2/install.sql`, sha256 `27f71c99365aa5f44dba5d3b7ca092a654fcf50e6931c4dbe96ba2a13f8b7e0e`;
- `https://github.com/microsoft/sql-server-samples/releases/download/adventureworks/AdventureWorks-oltp-install-script.zip`, 17 486 641 bytes, sha256 `58962e94ea386ef7cd3d8a08211bfd42a79d9b81bdd68fd4b6b0051de6c5bd42`.

**Cache and download.**

- Files SHALL be cached outside the repository: in `PANELOOM_AW_CACHE`, by default `${XDG_CACHE_HOME:-$HOME/.cache}/paneloom/adventureworks/`.
- A file SHALL be used only when its sha256 matches its pin, checked on every run, a cached file included.
- A download SHALL be capped at 32 MB and written under a temporary name, then renamed only after the hash matched.
- A mismatch SHALL stop the loader with `download_changed`, naming the file and both hashes, and SHALL leave no file under the pinned name.

**Conversion.** The CSVs SHALL be converted by `scripts/aw-csv.mjs`. It is a port of the port's `update_csvs.rb` (MIT, Copyright (c) 2020 Polangeles LTD; the notice is kept in the file) and exports a pure `convertCsv(text: string): string | null`, which returns `null` when the file needs no change. The zip SHALL be read with the Node standard library: stored and deflate entries only, and any other entry is an error. The converted files go to a temporary directory that is removed at exit. No downloaded file SHALL be executed on the host.

**Database.**

- The loader SHALL start the pinned PostgreSQL image of `deploy/compose.yaml` on `127.0.0.1` with a random port and password. It shares the container code of `scripts/run-integration.mjs` (moved to `scripts/pg-container.mjs`).
- It SHALL run `install.sql` with `psql -v ON_ERROR_STOP=1` inside the container, in a database it creates.
- It SHALL then, in one transaction:
  - drop the shorthand schemas `pe`, `hr`, `pr`, `pu` and `sa`;
  - create `eval_adventureworks` with the comment `paneloom:eval-seed`;
  - move every table, view and materialized view of `person`, `humanresources`, `production`, `purchasing` and `sales` into it with `ALTER … SET SCHEMA`;
  - check that it holds 68 tables, 19 views, 2 materialized views and 90 foreign keys. Any other count is `unexpected_shape`, with the counts.
- It SHALL run `ANALYZE` and create a login role with only `USAGE` on the schema and `SELECT` on its relations.
- It SHALL run the given command with `PANELOOM_EVAL_DATABASE_URL` set to that role's URL.
- It SHALL remove the container, and only that one, on every exit path (normal end, failure, `SIGINT`, `SIGTERM`, `SIGHUP`, and the 5-minute limit), and SHALL create no volume.
- It SHALL exit with the command's code, and SHALL never print a password or a database URL.

**`loadSeed`.**

- `loadSeed(url, "adventureworks")` SHALL load nothing. It SHALL check that `eval_adventureworks` exists with the marker comment (otherwise `seed_not_loaded`, whose message names the loader) and holds 89 relations (otherwise `unexpected_shape`).
- The `sandbox_is_internal_store` and `connection_failed` rules of "Seed loading" SHALL apply as for every dataset.
- Execute mode SHALL therefore work with the loader's read-only role.

**The static schema.** `seeds/adventureworks.schema.json` SHALL be `{ pins, schema }`:

- `pins` equals the loader's pins;
- `schema` is the introspection of `eval_adventureworks` as the read-only role with `relations`, `values`, `distinct` and `signals` and the default redaction, with `namespace` `"adventureworks"` and category values sorted.

`pnpm --filter @paneloom/evals gen:adventureworks` SHALL write the file through the loader, and the file is committed. `seedSchemas.adventureworks`, `seedCategoryValues.adventureworks`, `seedDistinct.adventureworks` and `seedSignals.adventureworks` SHALL come from it, keyed `table.column`. `schemaForCase`, `checkTables` and the offline run SHALL work from the file with no database and no download.

**The pinned check.** `pnpm --filter @paneloom/evals test:aw` SHALL run the AdventureWorks integration suite through the loader. It is not part of `test`, `test:integration` or the pull-request CI. The suite SHALL check that:

- the pins equal;
- a fresh introspection, normalised as above, deep-equals `schema`;
- the scripted answers of the 12 cases pass in execute mode (the scenario "Execute-mode truth" below).

An offline unit test SHALL check from the file that:

- there are 68 relations of kind `"table"`, 19 of `"view"` and 2 of `"materialized_view"`, and 88 relations;
- `buildPrompt` (`generate`) on `schemaForCase` of an `aw-*` case has `stats.tablesOmitted` above 0;
- `buildSelectionPrompt` for each `aw-*` prompt lists every table (no `omittedTables`) with `ceil(stats.chars / 3) + 256` at most 8192.

`summary.byTier.real` SHALL carry `maxCatalogChars`, `maxCatalogTokensEst` and, when not deterministic, `medianSelectionMs`, as `medium` and `heavy` do, and `toMarkdown` SHALL add its tier line.

#### Scenario: Pinned download

- **GIVEN** a cached zip whose last byte was changed
- **WHEN** the loader runs
- **THEN** it stops with `download_changed` before starting a container, names the zip and both hashes, and no file with the pinned name holds the changed bytes

#### Scenario: Flattened, with relations intact

- **WHEN** the loader has run
- **THEN** `eval_adventureworks` holds 68 tables, 19 views, 2 materialized views and 90 foreign keys, the schemas `pe`, `hr`, `pr`, `pu` and `sa` do not exist, `SELECT count(*) FROM eval_adventureworks.salesorderheader` as the read-only role is 31465, and `SELECT count(*) FROM eval_adventureworks.vemployeedepartment` is 290

#### Scenario: The static schema matches the database

- **GIVEN** the loaded database
- **WHEN** it is introspected as the read-only role with `relations`, `values`, `distinct`, `signals` and the default redaction, and normalised
- **THEN** it deep-equals `schema` of `seeds/adventureworks.schema.json`

#### Scenario: It does not fit, its catalog does

- **WHEN** the offline unit test runs
- **THEN** `buildPrompt` on the full schema leaves tables out (72 when measured), and every `aw-*` selection prompt lists all 89 relations within 8192 estimated tokens with 256 to spare

#### Scenario: Check only

- **GIVEN** a database without `eval_adventureworks`
- **WHEN** `loadSeed(url, "adventureworks")` is called
- **THEN** it rejects with `seed_not_loaded`, creates nothing, and the message names `scripts/adventureworks.mjs`

#### Scenario: The container goes

- **WHEN** the loader's command ends, fails, or the loader gets `SIGINT`
- **THEN** `docker ps -a` lists no container whose name starts with `pa-evals-aw-` from that run, and no volume was created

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
| `aw-units-by-category-too-deep` | four hops, over the depth limit | Units sold by product category. | `any_of`: `status_in` [clarification, failed]; or `status` ok with `uses_table` `salesorderdetail`, `uses_join` `productsubcategory`, `not_uses_join` `productcategory` and `assumptions_present`. An answer on `workorder.orderqty` (manufactured, not sold; three joins to category) passes neither path |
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

### Requirement: Case names exist in the schema

Every table, column and relation that a case names SHALL exist in the static schema of its dataset, for every case of every dataset: in its checks (also inside `any_of`), in the widget queries of its chat setup, and in its scripted answers. A check that names a missing name on purpose SHALL carry `"absent": true`. An offline unit test SHALL check this and name the case, the check or answer, and the missing name.

#### Scenario: A check names a column its table does not have

- **GIVEN** a case with a `uses_column` check on `workorder.status`, which the `adventureworks` schema does not have
- **WHEN** the offline unit test runs
- **THEN** it fails and names the case, `check uses_column` and `workorder.status`

#### Scenario: What is read

- **WHEN** the test reads a case
- **THEN** it reads the `table` of `uses_table`, `uses_column`, `not_uses_column`, `filter_on`, `added_groups_by`, `uses_join`, `not_uses_join` and `join_via`; the `tables` of `selection_includes` and `selection_chosen_includes`; the `via` of `join_via`; the column of `uses_column`, `not_uses_column`, `filter_on`, `filter_on_any`, `added_groups_by`, `uses_aggregation`, `uses_bucket`, `ordered_by`, `has_filter_widget_on` and `no_filter_widget_on` (of the named table, or of any table); and in every widget query the base table, the joins with their `via`, and the columns of the measures, dimensions and filters, and the tables of a selection answer

#### Scenario: Deliberate absence

- **WHEN** a check names a missing name on purpose, or a case is `offlineOnly`
- **THEN** the check carries `"absent": true` and is not read (its only use: `chat-answers-a-question`, `not_uses_column` `region`, the column the model was told does not exist); the scripted answers of an `offlineOnly` case are not read, because they script a failure a real model does not make
