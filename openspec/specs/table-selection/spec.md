# table-selection Specification

## Purpose

TBD - created by archiving change table-selection. Update Purpose after archive.

## Requirements

### Requirement: Selection runs only when the full schema does not fit

`generateDashboard`, `editWidget` and `chatTurn` SHALL first build their prompt with `buildPrompt` on the full schema, as before this change. When its `stats.tablesOmitted` is `0`, the flow SHALL use that prompt and make no selection call: the calls, their messages, the prompt ids, the trace and the result SHALL be exactly what they were before this change (the result has no `selection` key, `trace` has no `selection` key and `promptIds` holds no `select@2`). When `stats.tablesOmitted` is above `0`, the flow SHALL run table selection (the requirements below) once and build every prompt of that call, the first and the repair, on the selected schema. A cut of columns, samples or category values alone SHALL NOT start selection.

#### Scenario: A schema that fits

- **GIVEN** a schema of 3 tables that fits the budget and a scripted provider with one valid answer
- **WHEN** `generateDashboard` is called
- **THEN** the provider was called once with the messages of `buildPrompt` for the full schema, the result has no `selection`, and `trace.promptIds` is `["generate@6"]`

#### Scenario: A schema that does not fit

- **GIVEN** a schema of 120 tables of 15 columns each and a scripted provider whose first answer is `{"tables":["t_097"]}` and whose second is a valid dashboard on `t_097`
- **WHEN** `generateDashboard` is called
- **THEN** the provider was called twice, the first request's `maxOutputTokens` is `256` and its messages are those of `buildSelectionPrompt`, the second request's `<schema>` block holds `t_097`, `trace.promptIds` starts with `select@2`, and the result has `selection.via` `"model"` and `selection.tables` starting with `"t_097"`

#### Scenario: Only a column cut

- **GIVEN** a schema of 1 table with 80 columns
- **WHEN** `generateDashboard` is called
- **THEN** no selection call is made

### Requirement: The validated selection

The answer of the selection call SHALL be read with the JSON extraction of `parseModelOutput`, with one difference: when that extraction finds exactly one JSON object (or one fenced block) with other text around it, which `parseModelOutput` reports as `prose_around_json`, the selection SHALL use that object. Two or more objects, or none that parses, stay invalid. Step 2 and every other call SHALL keep `prose_around_json` as a parse error. The answer SHALL be accepted only as `{"tables": [<string>, ...]}` or as a clarification under the rules of `dashboard-generation` "Clarification". From `tables`, the flow SHALL keep the names that equal a table name of the schema exactly, drop repeats, and keep at most `selectionLimits.chosenMax` (8), in the given order. The selection SHALL fall back to the filter (next requirement) when the answer does not parse, has another shape, keeps no name, is a clarification while `clarificationAllowed` of the selection prompt is `false`, or when the selection call exceeds `selectionLimits.timeoutMs` (30 000 ms, or the call limit `callTimeoutMs` when that is lower) or fails with `provider_timeout` before the total time limit is reached. A clarification that is allowed SHALL end the call with the clarification result of the flow (`status: "clarification"` for generate and edit, `outcome: "clarify"` for chat), and no step-2 call is made. Every other provider error, a cancel and the total time limit SHALL end the call as they do today, with no step-2 call. No selection answer SHALL be repaired.

#### Scenario: Unknown names are dropped

- **GIVEN** a selection answer `{"tables":["orders","Orders","nope","orders","customers"]}` on a schema with `orders` and `customers`
- **WHEN** the selection is validated
- **THEN** the chosen list is `["orders", "customers"]`

#### Scenario: Prose around the one JSON object

- **GIVEN** the recorded selection answer `The view rpt_employee_headcount has department but no overtime hours. hr_employee_snapshot has both department and overtime_hours, so it is the table that answers the request.\n\n{"tables": ["hr_employee_snapshot"]}` on a schema with both tables
- **WHEN** the selection is validated
- **THEN** the chosen list is `["hr_employee_snapshot"]` and `trace.selection` has `via` `"model"` and `outcome` `"tables"`; `First {"tables":["a"]} or {"tables":["b"]}` stays `invalid` (`multiple_json`), and `parseModelOutput` of the recorded text still gives `prose_around_json`

#### Scenario: Too many

- **WHEN** the answer names 11 existing tables
- **THEN** the first 8 are kept

#### Scenario: Invalid answers use the filter

- **WHEN** the selection answer is `not json`, `{"tables":"orders"}`, `{"tables":["nope"]}`, or the selection call is still pending after 30 seconds
- **THEN** the flow continues with the filter, the result has `selection.via` `"filter"`, and `trace.selection.outcome` is `invalid`, `invalid`, `empty` and `timeout`

#### Scenario: A question

- **GIVEN** `priorClarifications` `0` and the selection answer `{"clarification":{"question":"Which data?","options":["Orders","Tickets"]}}`
- **WHEN** `generateDashboard` is called
- **THEN** the result is `status` `"clarification"` with that clarification and the provider was called once

#### Scenario: Provider down

- **WHEN** the selection call fails with `provider_unreachable`
- **THEN** the result is `failed` with that code and no second call was made

### Requirement: The fallback filter

`scoreTables(request, schema)` SHALL be pure and deterministic and SHALL return every table with a score:

- Text SHALL be normalized with NFKC and lowercased, and split at every character that is not a Unicode letter or digit. Names SHALL also be split at `_` and at lower-to-upper and letter-to-digit boundaries.
- Request tokens shorter than 3 characters and the words of a fixed stop list SHALL be dropped. The list is about 40 English words and holds at least `show`, `the`, `per`, `by`, `with`, `all`, `total`, `count`, `number`, `average`, `list`, `chart`, `dashboard`.
- Plurals SHALL be reduced on both sides: a final `ies` becomes `y`; a final `es` after `s`, `x`, `z`, `ch` or `sh` is removed; a final `s` not after `s` is removed.
- Two tokens SHALL match when they are equal, or when both have at least 4 characters and one is a prefix of the other.
- A table SHALL score 3 for each request token that matches a token of its name, and 1 for each request token that matches a token of any of its visible columns, counted once per token. A hidden column SHALL never count.
- A view (`kind` `view` or `materialized_view`) whose score is above 0 SHALL get 2 more. A view that does not score gets no bonus.
- There SHALL be no synonym list.

The filter's choice SHALL be the tables with a score above 0, ordered by score and then by schema order, at most `selectionLimits.chosenMax`. When no table scores and there is no pinned table, step 2 SHALL get the full schema in its own order (`selection.via` `"order"`).

#### Scenario: Words and plurals

- **GIVEN** the tables `wh_shipments (id, carrier_id, shipped_at)`, `wh_carriers (id, carrier_code)` and `orders (id, amount)`
- **WHEN** `scoreTables("Shipments by carrier", schema)` is called
- **THEN** `wh_shipments` scores 3 + 1 = 4 (`shipment` in the name, `carrier` in `carrier_id`), `wh_carriers` scores 3 + 1 = 4, `orders` scores 0, and the choice is `["wh_shipments", "wh_carriers"]`

#### Scenario: A view is preferred

- **GIVEN** the table `crm_accounts (id, segment)`, the table `fin_invoices (id, account_id, amount)` and the view `rpt_account_revenue (segment, revenue)`
- **WHEN** `scoreTables("Revenue by account segment", schema)` is called
- **THEN** `rpt_account_revenue` scores 6 + 2 + 2 = 10 (`revenue` and `account` in the name, 3 each; `revenue` and `segment` in the columns, 1 each; the view bonus 2), `crm_accounts` scores 3 + 1 = 4, `fin_invoices` scores 1, and the choice is `["rpt_account_revenue", "crm_accounts", "fin_invoices"]`

#### Scenario: Hidden columns do not count

- **WHEN** the only match of a table is a column with `redacted: true`
- **THEN** its score is 0

#### Scenario: Deterministic

- **WHEN** `scoreTables` runs twice on the same deeply frozen input
- **THEN** the results are deeply equal and the input is unchanged

### Requirement: The schema of step 2

The schema given to `buildPrompt` after selection SHALL hold these tables, each once, in this order, at most `selectionLimits.totalMax` (12), except that pinned tables are never dropped:

1. the pinned tables;
2. the chosen tables in their order;
3. the tables that have a relation to or from at least two tables of 1 and 2 (bridges), in schema order;
4. the tables one relation away from any table of 1 and 2, in schema order.

A view has no relation (introspection lists foreign keys between tables only), so it adds no bridge and no neighbour. A chosen or pinned view SHALL be kept like a table and SHALL NOT be dropped for having no relation. Its `kind` reaches step 2 as before. It SHALL carry the `relations` of the full schema unchanged (the prompt builder lists only those whose two tables are included), and the `namespace` and `truncated` of the full schema. In every table of it, the visible columns SHALL be ordered with the columns whose name tokens match a request token (the rules of the filter) first, in their order, then the others in their order. The flow SHALL validate answers against the full schema, as before. The pinned tables are the base table and the joined tables of the query of: for `editWidget`, the edited widget; for `chatTurn` with a `widgetId`, the selected widget, then every other widget of the dashboard; for `chatTurn` without one, every widget of the dashboard, which then come after the chosen tables (2 before 1).

The step-2 prompt SHALL never leave out a pinned or chosen table while another way to fit exists. The flow builds the prompt on this schema; when it includes fewer tables than the pinned and chosen ones together, the bridges and neighbours have already been left out (the budget cuts tables from the end), and the flow SHALL then cut the columns of the pinned and chosen tables and build again: a column whose name tokens match a request token and a key column (named `id`, or ending in `_id` or `Id`) always stay; of the other columns, each table keeps the same number from the start of its request order, the largest number with which every pinned and chosen table fits. The prompt then has `stats.truncated` `true`. A bridge or a neighbour is never cut, only left out. Only when even the key and matching columns do not fit is a chosen table left out, as the budget cuts. Every prompt of the call (the first and each repair, which has less room) is fitted this way on the same step-2 schema. `selection.tables` SHALL be the tables that the first step-2 prompt included.

#### Scenario: Bridges first

- **GIVEN** a chosen list `["orders", "products"]` and the relations `order_items → orders`, `order_items → products`, `orders → customers`
- **WHEN** the schema of step 2 is built
- **THEN** its tables are `orders`, `products`, `order_items`, `customers`

#### Scenario: A view has no neighbours

- **GIVEN** the chosen list `["rpt_account_revenue"]` (a view) and relations among the other tables only
- **WHEN** the schema of step 2 is built
- **THEN** its only table is `rpt_account_revenue`, with `kind` `"view"`

#### Scenario: Relations stay consistent

- **WHEN** the schema of step 2 holds `orders` and `customers` but not `addresses`
- **THEN** the step-2 `<schema>` block lists the relation `orders → customers` and no relation to `addresses`

#### Scenario: A wide table

- **GIVEN** a table of 150 visible columns whose column 110 is `overtime_hours`, chosen for the request "Average overtime hours by department"
- **WHEN** the step-2 prompt is built
- **THEN** `overtime_hours` and `department` are among its 60 listed columns

#### Scenario: Chat keeps the dashboard's tables

- **GIVEN** a dashboard whose widget reads `ar_invoices` joined to `customers`, a schema of 45 tables that does not fit, and a selection answer `{"tables":["work_orders"]}`
- **WHEN** an unscoped chat turn is made
- **THEN** the step-2 `<schema>` block holds `work_orders`, `ar_invoices` and `customers`

#### Scenario: A scoped turn

- **WHEN** a chat turn is scoped to a widget on `ar_invoices` and the selection answer names `work_orders`
- **THEN** `ar_invoices` is the first table of the step-2 schema

#### Scenario: Chosen tables lose columns, not their place

- **GIVEN** three chosen tables of 62 columns each (`id`, a key column and 60 others) whose step-2 prompt includes only two of them, and two neighbours
- **WHEN** the `generate` prompt of step 2 is built
- **THEN** it includes the three chosen tables and no neighbour; each chosen table keeps `id`, its key column and every column that matches the request, and fewer columns than before; and with one more column per table a chosen table would be left out

#### Scenario: The repair of a request on three erp tables

- **GIVEN** the step-2 schema of `erp-spend-by-supplier-country` (chosen `purchase_order_lines`, `purchase_orders`, `suppliers`) and a `repair` with a request of about 2 000 characters and a previous answer of 6 000
- **WHEN** the repair prompt is built
- **THEN** it includes the three chosen tables, which the plain fit would not (it would leave out `suppliers`)

### Requirement: One selection per call

A repair prompt SHALL be built on the same schema of step 2 as the first prompt. `generateDashboard` with `attempts` above 1 SHALL make the selection once and use it for every attempt. No call of `generateDashboard`, `editWidget` or `chatTurn` SHALL make more than one selection call.

#### Scenario: Repair reuses it

- **GIVEN** a schema that does not fit, and the answers `{"tables":["t_097"]}`, an invalid dashboard and a valid one
- **WHEN** `generateDashboard` is called
- **THEN** there are 3 calls, the first a selection, and the `<schema>` blocks of the second and third are equal

#### Scenario: Attempts reuse it

- **WHEN** the same runs with `attempts` `3` and every dashboard answer invalid
- **THEN** exactly one request has `maxOutputTokens` `256` (the selection) and `trace.promptIds` holds `select@2` once

### Requirement: The result says which tables were considered

When selection ran, the result of `generateDashboard` and `editWidget` (every status), and of `chatTurn` (every outcome), SHALL carry `selection: { via: "model" | "filter" | "order", tables: string[], total: number }`. `tables` holds the names of the tables of the step-2 schema that `buildPrompt` included under its budget, in their order. `total` is the number of tables of the full schema. A clarification from the selection call carries `via` `"model"` and `tables` `[]`. Without selection the key SHALL be absent.

#### Scenario: Filter

- **WHEN** the selection answer was invalid and the filter chose `wh_shipments` and `wh_carriers` of 200 tables
- **THEN** `selection` is `{ via: "filter", tables: ["wh_shipments", "wh_carriers", ...neighbours], total: 200 }`

### Requirement: Selection tokens are counted

The token usage of the selection call (`trace.selection.usage`) SHALL be added by the backend's token accounting (`settleTokens`) to the usage of the attempts. The per-actor and per-source budgets therefore count it. A provider that reports no usage for the selection call is treated as one that reports none, as today.

#### Scenario: Budget

- **GIVEN** a selection call with usage `{ inputTokens: 5000, outputTokens: 20 }` and one attempt with `{ inputTokens: 4000, outputTokens: 800 }`
- **WHEN** the generation is settled
- **THEN** 9000 input and 820 output tokens are counted
