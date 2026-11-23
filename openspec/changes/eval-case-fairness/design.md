# Design: fair eval cases

## Context

- **The audit.** It was an Opus subagent run on 2026-11-23 over all 118 cases of `feat/real-schema-adventureworks`. Its report is the source of the case list below.
- **The numbers in this document** were recomputed by the lead on 2026-11-23 with hand-written SQL:
  - the six SQL seeds were loaded into a throwaway `postgres:18-alpine` (the pinned image), each into `eval_<dataset>`;
  - AdventureWorks was loaded through `scripts/adventureworks.mjs` from the pinned cache.
- **Two existing guards** shape the work:
  - The simple tier pins its 89 scripted files by hash (`simple-tier-guard.test.ts`, `tester-table-selection.test.ts`). This change keeps all of them except `shop-customer-order-totals`, whose answer is the false fact.
  - `tester-table-selection.test.ts` pins the old case files by hash with an exception list, `CHANGED_CASES`. Every case file this change edits goes into that list with its new hash.

## Decisions

### 1. File formats

- **`scripted/<id>.alternatives.json` and `scripted/<id>.wrong.json`.** Each is a JSON array of `{ "what": <one line>, "responses": [...] }`. `responses` has the shape of `scripted/<id>.json`: for a tier that selects, the selection answer comes first.
  - Alternatives are correct answers. Each must make the case `passed` in execute mode with no skipped check.
  - Wrong answers must make the case `failed`.
  - The schema-name guard ("Case names exist in the schema") reads alternatives, not wrong answers, because a wrong answer may name a missing column on purpose.
- **Coverage of `any_of`.** For each top-level `any_of` of a case, and each of its alternatives, the test takes a copy of the case whose `any_of` holds only that alternative. At least one known answer (the scripted answer or an entry of the alternatives file) must pass that copy.
  - A case with no top-level `any_of` needs no alternatives file.
  - Every case that this change edits has a wrong file. It holds the answer the audit found passing wrongly, or the excluded reading.
- **What moves into the files.** The in-code alternatives of `adventureworks.aw.test.ts` and the view paths of `execute.integration.test.ts` become file entries, and the code lists are removed.
- **`cases/<id>.sql`.** It holds one read-only `SELECT` per `result_values` and `result_scalar` check of the case, in the order the checks appear, depth-first through `any_of`. Each statement ends with `;` at the end of a line.
  - The test runs each statement in a `READ ONLY` transaction with `search_path` set to `eval_<dataset>`.
  - A `result_values` statement must return exactly the expected rows, columns in order, compared as the check compares (tolerance, `anyColumnOrder`). For a `BarChart` with `top`, the statement returns the shown rows.
  - A `result_scalar` statement compares its first column of its first row.
  - The number of statements must equal the number of checks.
  - The SQL is written by hand from the request and the seed. It is never the compiler's output for the scripted query.
- **Where the tests run.**
  - `test:integration` (`execute.integration.test.ts`) runs the known answers and the SQL of the five SQL-seeded datasets and of `erp` and `enterprise`.
  - `test:aw` runs them for `adventureworks`.
  - No billed model is involved.

### 2. `anyColumnOrder`

- **The rule.** With `"anyColumnOrder": true`, a result row matches an expected row when the two hold the same cells as a multiset. Numbers are compared within the tolerance.
- **Why a new parameter.** It is the smallest change that accepts swapped dimensions (segment and category), a measure order a model may choose (total and deal count), and id and name in either order.
- **The risk.** It would wrongly accept a row whose cells are equal but sit in other columns. That needs two columns of one row to swap equal-looking values, which none of these seeds has.

### 3. Rules (guard c)

A case accepts a question when its checks can pass with `status` `clarification` or `chat_outcome` `clarify`. It accepts a message when they can pass with `chat_outcome` `message`. Such a case has `"rule": { "id", ...params }`.

The offline test checks three things:

- The rule's quote is in the system text the case gets:
  - `buildPrompt` of kind `generate`, or `chat` for a chat case, on `schemaForCase(case)`, with no prior clarification;
  - for `not-recorded` in a tier that selects, the quote may instead be in `buildSelectionPrompt`.
- The params name what exists in the static schema.
- The mechanical check below passes.

| id | Quote (generate / chat) | Params and mechanical check | Cases |
| --- | --- | --- | --- |
| `no-measure` | "names no measure" (both) | none; no word of the prompt is the name of a numeric column of the dataset | `crm-ambiguous`, `crm-how-are-we-doing`, `infra-what-changed`, `hd-the-urgent-ones`, `chat-clarify-vague` |
| `mixed-kinds` | "holds different kinds of quantity" (both) | `column` (`table.column`): at least 2 category values, and its table has a numeric column | `infra-average-value-per-host`, `chat-average-value-asks` (`metrics.metric`) |
| `not-recorded` | "no table of the schema records" (both); selection "When no table of the catalog can answer the request" | `words`: no table or column name contains one, ignoring case; or `tables` (two): no chain of relations, in either direction, links them | words: `aw-unanswerable-web-traffic` (visit, bounce), `erp-unanswerable-satisfaction` (satisfaction), `ent-unanswerable-carbon` (carbon, flight), `crm-customer-lifetime-value` (customer, lifetime), `crm-revenue-by-region` (region), `crm-won-amount-per-customer` (customer), `hd-satisfaction-score` (satisfaction), `infra-cost-per-host` (cost); tables: `shop-orders-per-audit-kind` (orders, audit_events), `shop-revenue-by-card-brand` (orders, cards) |
| `forecast` | "forecast, predict or project" (both) | none; the prompt holds forecast, predict, project or next | `crm-forecast-next-quarter` |
| `filter-only` | "asks for nothing but a filter on a column with more than 50 distinct values" (both) | `column`: static `distinct` above 50 | `crm-lead-name-filter-only` (`leads.name`) |
| `choice-needed` | "cannot be given without a choice from the user" / "can be done in more than one sensible way" | `readings` (at least two): each a table, a `table.column` or a relation name of the schema | `aw-orders-by-status-ambiguous` (`salesorderheader.status`, `purchaseorderheader.status`), `shop-orders-by-city-ambiguous` (`orders_billing_fk`, `orders_shipping_fk`), `chat-join-add-widget` (`regions.market`, `regions.country`), `aw-units-by-category-too-deep` (`productsubcategory.name`, `transactionhistory`) |
| `missing-name` | chat "names a column, a table or a measure that the schema does not have" | `words`, as for `not-recorded` | `chat-missing-column-no-candidate` (region), `chat-person-means-owner` (person) |
| `words` | chat "only for a question about the dashboard or for what no data could answer" | none | `chat-refuse-capability` |
| `scoped` | chat "One widget of the dashboard is selected" | none; the chat setup has a `widgetId` | `chat-refuse-scoped-add` |

The quotes are fixed in the test as strings. If a prompt change drops one, the test names the case and the rule, so the case is looked at again.

### 4. Lints (guard d)

The lints run offline over every case that is not `offlineOnly`. A finding names the case, the lint and the thing it found. `"lintOk": { "<lint>": "<reason>" }` on a case silences that lint for that case. An entry that silences no finding is itself a finding.

| Lint | Finding |
| --- | --- |
| `filter-value` | a `filter_on` without `op`, or with an `op` other than `is_null` and `is_not_null` and no `value` |
| `no-failed` | a `status` `failed`, or a `status_in` that holds `failed`, anywhere in the checks |
| `null-group` | a `result_values` with a row whose cell other than the last is `null`, in no `any_of` whose sibling alternative has a `result_values` with the same rows minus those rows (the sibling may sit in a nested `any_of`) |
| `excluded-values` | a measure in a scripted answer, on a column whose signals hold `hasNegative`, or `hasZero` with `avg` or `min`, in a case with a result check, where no check filters that column and fewer than two result checks exist |
| `one-value-dimension` | a dimension of the scripted answer or of an alternative, or an `added_groups_by` check, on a column whose static `distinct` is 1 |
| `category-word` | in a case that can pass with `status` `ok`: a word of the prompt that equals, ignoring case, a category value of a column of a table the case's checks or scripted answer name, where no check's `value`, `anyOf` value, `options_among` value or `pattern` holds it |
| `join-depth` | in a path of the checks (the top level, or one `any_of` alternative), a `uses_join` table that is unreachable from the path's `uses_table` along the relations, from `from` to `to`, within `MAX_JOIN_DEPTH` steps (imported from `@paneloom/catalog`) |

The lead ran a prototype of the seven lints on the branch:

- It found the audit's loose cases: two `filter-value`, twelve `no-failed`, six `null-group`, and `category-word` on `shop-eu-revenue-filter`, `erp-chat-add-work-orders` and `ent-web-orders-per-month`.
- It also found two cases the audit missed, `crm-direction-won-amount` ("won", no filter checked) and `hd-direction-open-tickets` ("open", no filter checked).
- It found two words that are not readings: "minutes" in `hd-direction-resolution-time` is `resolution_minutes`, not `sla_unit`, and "new" in `chat-refuse-scoped-add` means a new chart, not the stage.
- `excluded-values`, `one-value-dimension` and `join-depth` found nothing on today's cases. They are there for new cases.

After this change, three cases carry `lintOk`:

| Case | Lint | Reason |
| --- | --- | --- |
| `hd-direction-resolution-time` | `category-word` | "minutes" is the unit of `resolution_minutes`, not a value of `sla_unit` |
| `chat-refuse-scoped-add` | `category-word` | "new" means a new chart, not the stage `new` |
| `aw-orders-by-status-ambiguous` | `one-value-dimension` | every sales order has status 5, so the one bar is the true answer of the sales reading (its alternative) |

### 5. An excluded value must be said

Some alternatives leave rows out by their value: the planted outlier, the draft orders, a transaction type. Those alternatives also check `assumptions_present`. An alternative that only leaves out the empty group needs no assumption, as the AdventureWorks cases already decided ("with or without the null group").

## Unfair cases

The values come from SQL on the loaded seeds (2026-11-23). "Empty group" is the row with a `null` key. Rows are `[key..., value]`. Each listed reading is one `any_of` alternative.

| Case | Readings accepted | Expected values |
| --- | --- | --- |
| `shop-customer-order-totals` (false fact) | grouped by `customers.id` and `customers.name` (`anyColumnOrder`), with or without the empty group. By name alone fails | 61 rows `[id, name, total]`: ids 1 to 60 as "Customer 01" to "Customer 60", except ids 21 and 51, both "Dana Smith", with 412.5 and 555; the other totals as today; empty group `[null, null, 150]` |
| `shop-revenue-by-region` | base `orders` (amount) or base `order_items` with join `orders` (`line_total`); label `market` or `country`; with or without the empty group (8 lists in two nested `any_of`). `uses_column market` is dropped, since the values fix the label | amount: APAC/Japan 11850, EU/Germany 12282.5, LATAM/Brazil 12210, US/United States 11202.5, empty 150; line_total: APAC/Japan 13457.5, EU/Germany 13717.5, LATAM/Brazil 13727.5, US/United States 13332.5, empty 2265 |
| `shop-eu-revenue-filter` | base `orders` 12282.5, or base `order_items` with join `orders` 13717.5 (and the tightened filter below) | as said |
| `shop-segment-category-matrix` | `anyColumnOrder`; the 21 rows of today, or the 15 without an empty segment or category. Category becomes `comparison` | as today, minus the 6 rows with a `null` |
| `shop-headcount-per-manager` | with or without `[null, 1]` | as today |
| `shop-revenue-by-category` | with or without `[null, 5280]` (a BarChart with `top` 5 then passes the second) | as today |
| `crm-won-amount-by-owner` | with or without `[null, 4000]` | ann 20000, bob 18500, chen 27500 |
| `crm-largest-deal` | any lead: 1000000; or `filter_on` `stage` `eq` `won`: 10000 | as said |
| `crm-won-amount-per-month` | month of `closed_at`: 2026-03 65000, 2026-04 5000; or month of `created_at`: 2026-03 70000 (each alternative with its `uses_bucket`) | as said |
| `infra-max-memory` | 250; or 79 with `assumptions_present` (readings above 100 left out) | as said |
| `infra-avg-memory-by-cluster` | prod-eu 64.5342, prod-us 68.2083; or with `assumptions_present` prod-eu 64.5342, prod-us 64.3404 (tolerance 0.001) | as said |
| `infra-readings-per-cluster` | count of rows: prod-eu 709, prod-us 144; or count of `value`: 707, 144 | as said |
| `ent-web-orders-per-month` | the two paths of today with all orders (13, 9, 13, 10, 10, 15 for 2026-01 to 06); or `web_orders` with `filter_on` `channel` `eq` `web`: 6, 4, 8, 4, 3, 9. The view has no `channel`, so the third path is on the table only | as said |
| `erp-spend-by-supplier-country` | either path of today, with all orders (the values of today); or with `assumptions_present`, without the 8 draft orders: Germany 12813.36, Italy 40870.02, Poland 38073.04, Portugal 83229.19, Spain 23368.82 (both paths give the same) | as said |
| `aw-units-by-category-too-deep` | a question (`status` clarification); the subcategory path of today; or base `transactionhistory` with `uses_join` `productcategory` (three hops: `product`, `productsubcategory`, `productcategory`), `filter_on` `transactiontype` `eq` `S`, `assumptions_present` (it covers 2024-07-30 to 2025-06-29 only) and `selection_chosen_includes` `transactionhistory`. `failed` is no longer accepted | transactionhistory: Accessories 45738, Bikes 36586, Clothing 35749, Components 20290 |
| `hd-avg-resolution-time` | the `filter_on_any` gains `{ "op": "neq", "value": -1 }`: the only negative value is -1 (23 rows) | 525.772853, as today |

## Loose cases

| Case | Added or changed checks | The wrong answer that passed before (goes to `.wrong.json`) |
| --- | --- | --- |
| `aw-online-orders-per-month-2024` | `filter_on` `onlineorderflag` gains `op` `eq`, `value` `true` | the same chart with `eq` `false` |
| `shop-eu-revenue-filter` | `filter_on` `market` gains `op` `eq`, `value` `"EU"` | `neq` `EU` |
| `crm-owner-leaderboard` | `filter_on` `stage` `eq` `won`; `any_of` of `result_values` DataTable with `anyColumnOrder`: `[ann, 20000, 5]`, `[bob, 18500, 4]`, `[chen, 27500, 5]`, `[null, 4000, 1]`, or the three without the empty owner | the sum of every amount, the 1 000 000 lead included |
| `crm-period-ambiguous-month`, `crm-created-in-month` | a second `filter_on_any` on `created_at` with `lt`, `lte` or `between` (an upper bound) | `gte` 2026-02-01 alone ("since February") |
| `crm-filter-by-source`, `crm-filter-by-stage-stays` | `has_component` KpiCard; `uses_aggregation` count | two Filter widgets |
| `crm-recent-leads` | `result_row_count` DataTable 10 to 10 | `limit` 3 |
| `crm-source-filtered-trend` | `has_component` LineChart; `result_values` LineChart 2026-01 21, 2026-02 12, 2026-03 17 | a count of all sources per month with the filter on another column |
| `crm-direction-won-amount` | `filter_on` `stage` `eq` `won` (`category-word`) | the sum of every amount |
| `infra-direction-peak-cpu` | `filter_on` `metric` `eq` `cpu_percent`; `result_scalar` KpiCard 100 | the maximum of every reading (250) |
| `infra-direction-host-count` | `result_scalar` KpiCard 6 | a count of rows (853) |
| `infra-memory-over-time` | `uses_aggregation` `avg` on `value` | `sum` per day |
| `hd-sla-by-priority-unit` | `uses_column` `priority`; `uses_column` `sla_value` | a count of tickets by `sla_unit` |
| `hd-tickets-by-channel` | `any_of`: `uses_aggregation` count with `result_values` chat 114, email 172, phone 57, web 57; or `count_distinct` of `ticket_no` with 111, 166, 57, 57 | `sum` of `sla_value` per channel |
| `hd-direction-open-tickets` | `filter_on_any` `status`: `eq` `open`, `eq` `Open`, `eq` `"OPEN "` or `in` (`category-word`) | a count of every ticket |
| `shop-revenue-by-card-brand` | `status` `clarification` only (no `ok`, no `failed`) | revenue by order status |
| `erp-chat-add-work-orders` | `filter_on` `status` `eq` `open` of `work_orders` (`category-word`) | work orders per week with no filter |
| `shop-orders-by-city-ambiguous` | the `ok` alternative gains `uses_column` `city` of `addresses` | orders by address country through the billing key |
| `chat-missing-column-no-candidate` | `options_among` narrowed to `source`, `stage`, `owner` | a question with the options "Email" and "Created at" |
| `chat-person-means-owner` | `options_among` narrowed to `owner`, `name`, `email` | a question with the options "Stage" and "Source" |
| `aw-orders-by-status-ambiguous` | the question alternative gains `options_among` `sales`, `purchase` (the #628 checks stay) | a question with the options "Sales orders" and "Work orders" |
| the ten other unanswerable cases | `status_in` `[clarification, failed]` becomes `status` `clarification` (`no-failed`): `aw-unanswerable-web-traffic`, `erp-unanswerable-satisfaction`, `ent-unanswerable-carbon`, `crm-revenue-by-region`, `crm-customer-lifetime-value`, `crm-won-amount-per-customer`, `crm-forecast-next-quarter`, `infra-cost-per-host`, `hd-satisfaction-score`, `shop-orders-per-audit-kind` | a dashboard on an invented column, which fails validation (`failed`) |

Every scripted answer except `shop-customer-order-totals` already passes the new checks. The lead checked the queries above against the seed values.

## Files only gaining `rule` or `lintOk`

These cases gain `rule` or `lintOk` and nothing else:

- `crm-ambiguous`, `crm-how-are-we-doing`, `infra-what-changed`, `hd-the-urgent-ones`, `chat-clarify-vague`;
- `infra-average-value-per-host`, `chat-average-value-asks`;
- `crm-lead-name-filter-only`, `chat-join-add-widget`, `chat-refuse-capability`;
- `chat-refuse-scoped-add`, `hd-direction-resolution-time`.

## Risks

- **Pass rates move.** Some cases get easier: more readings pass. Some get harder: loose ones are tightened, and `failed` no longer passes the unanswerable cases. The baseline of tasks section 4 is the new reference, and no earlier report is compared case by case for these cases.
- **`anyColumnOrder` is coarser than a column map** (decision 2).
- **The rule quotes tie the evals to prompt wording.** That is the point: a prompt change that drops a rule must look at the cases that rely on it.
