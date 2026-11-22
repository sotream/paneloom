## MODIFIED Requirements

### Requirement: Checks

A check is evaluated against the result of `generateDashboard` for the case (`status`, `dashboard`, `widgets`, `clarification`). The types and their rules SHALL be:

| type | parameters | passes when |
| --- | --- | --- |
| `status` | `equals` | the result status equals `equals` |
| `has_component` | `component`, `min` (default 1) | the dashboard has at least `min` widgets of that component |
| `widget_count` | `min?`, `max?` | the number of widgets of the dashboard is within the bounds |
| `uses_table` | `table` | there is at least one widget and every widget's query has `table` equal to the parameter |
| `uses_column` | `column` | some widget's query uses `column` as the `field` of a measure, a dimension or a filter condition |
| `uses_aggregation` | `agg`, `field?` | some widget has a measure with that `agg` (and that `field`, when given) |
| `uses_bucket` | `bucket`, `field?` | some widget has a dimension with that `bucket` (and `field`) |
| `filter_on` | `field`, `op?`, `value?` | some widget's `query.filters` has a condition on `field` (with that `op` and a `value` deeply equal, when given) |
| `has_filter_widget_on` | `field` | some `Filter` widget's first dimension has that `field` |
| `limit_at_most` | `component`, `n` | there is a widget of that component and every such widget shows at most `n` rows: `query.limit`, and for a `BarChart` with `props.top` whose `categoryOrder` is not `natural` the smaller of `query.limit` and `top` (the rows the user sees: `top` is how many bars such a chart shows, and a chart in natural order ignores `top` and shows every row; the owner decided this on 2026-11-22) |
| `ordered_by` | `field`, `dir` | some widget has an `orderBy` entry with `dir` whose `by` is the alias of a dimension or measure on `field` |
| `no_error_widgets` | none | the result has `widgets` and none has status `error` |
| `clarification` | `minOptions` (2), `maxOptions` (4) | the result is a clarification with a number of options within the bounds |
| `result_scalar` | `component`, `value`, `tolerance` (1e-6) | execute mode only: the first widget of that component, executed, has a first row whose first measure column equals `value` within `tolerance` |
| `result_values` | `component`, `values`, `tolerance` (1e-6) | execute mode only: the first widget of that component, executed, returns rows that, as arrays of cell values in the result column order, equal `values` as a multiset (the order of rows is ignored; numbers within `tolerance`, other values equal); for a `BarChart` with `props.top` whose `categoryOrder` is not `natural` and more rows than `top`, only the bars it shows are compared: the `top` rows with the largest value (the last result column), an empty value sorting last as in the chart; a chart in natural order is compared on every row |

A `CheckResult` is `{ type, status: "passed" | "failed" | "skipped", detail? }`; `detail` is a single line of at most 200 characters without data values. Execute-only checks are `skipped` in static mode. A check on a result without a dashboard fails (except `status` and `clarification`).

#### Scenario: Static checks on a dashboard

- **GIVEN** a result whose dashboard is `EXAMPLE_DASHBOARD` (four widgets, one per catalog component except `Filter`)
- **WHEN** each static check is evaluated
- **THEN** `has_component` KpiCard passes and `has_component` Filter fails; `has_component` DataTable with `min` 2 fails; `widget_count` `{ min: 4, max: 4 }` passes and `{ max: 3 }` fails; `uses_table` `leads` passes and `other` fails; `uses_column` `created_at` and `stage` pass and `amount` fails; `uses_aggregation` `count` passes, `sum` fails; `uses_bucket` `month` on `created_at` passes, `day` fails; `filter_on` `created_at` passes, with `op` `gte` and `value` `"2026-01-01"` passes, with `op` `lte` fails; `limit_at_most` `{ component: "DataTable", n: 100 }` passes and `n` 99 fails; `ordered_by` `{ field: "created_at", dir: "desc" }` passes and `asc` fails; `no_error_widgets` passes; `has_filter_widget_on` stage fails

#### Scenario: A BarChart's top

- **GIVEN** a BarChart with `query.limit` 50
- **WHEN** `limit_at_most` `{ component: "BarChart", n: 3 }` is evaluated without `top`, with `top` 3, with `top` 4, with `top` 4 and `query.limit` 2, and with `top` 3 and `categoryOrder` `natural`
- **THEN** it passes only for the second and the fourth; and in execute mode `result_values` of a chart with `top` 3 over four rows and one empty value compares the three largest, and in natural order every row

#### Scenario: Status, clarification and failures

- **WHEN** the result is a clarification with 3 options, a failed result, and a partial result
- **THEN** `status` `clarification` passes only for the first; `clarification` passes for the first and fails for the others; `no_error_widgets` fails for the partial and the failed result; every dashboard check fails for the first two

#### Scenario: Skipped in static mode

- **WHEN** `result_scalar` and `result_values` are evaluated in static mode
- **THEN** both are `skipped`

#### Scenario: Execute checks

- **GIVEN** execute mode and a dashboard whose `KpiCard` counts the rows of `leads`
- **WHEN** `result_scalar` KpiCard 200 and 201 are evaluated
- **THEN** the first passes and the second fails; and `result_values` for a bar chart of leads per stage passes with the values of the funnel in any row order and fails when one count is changed

### Requirement: Fifteen join cases with scripted answers

The cases SHALL grow by these, each with `dataset` `shop` and a scripted answer in `packages/evals/scripted/<id>.json` that a good model would give (valid against `toSourceSchema("shop", seedSchemas.shop)`, with valid layouts, satisfying every check including the execute-only ones). The ideas and their checks:

1. `shop-revenue-by-region` (comparison): "Show revenue by customer region." `status` ok; `uses_table` orders; `uses_join` customers and regions; `uses_column` `market` of `regions`; `uses_aggregation` sum; `result_values`.
2. `shop-top-customers-table` (table): "The five customers with the highest order totals, as a table." DataTable; `uses_join` customers; `limit_at_most` 5; `ordered_by`; `result_values`.
3. `shop-revenue-by-category` (comparison): "Revenue by product category." base `order_items`; `uses_join` products and categories; `result_values`.
4. `shop-avg-customer-age-by-status` (comparison): "Average customer age by order status." `uses_column` `age` of `customers` in a measure (a joined measure), `uses_join` customers; `result_values`.
5. `shop-orders-by-city-ambiguous` (ambiguous): "Orders by city." two keys lead to `addresses`: `any_of` a clarification whose options mention billing and shipping, or an answer with `join_via` `addresses` `orders_billing_fk` or `orders_shipping_fk` and an `assumptions_include` of `billing|shipping`.
6. `shop-headcount-per-manager` (comparison): "Headcount per manager." `uses_join` employees with `as`, `uses_column` `name` of the join; `result_values` with the employee that has no manager as an empty group.
7. `shop-customer-order-totals` (table): "Each customer with the total of their orders." the fan-out trap: `uses_table` orders, `uses_join` customers, `result_values`; a scripted answer that starts from `customers` fails the validator with `join_fan_out` and is not the scripted answer.
8. `shop-revenue-by-card-brand` (unanswerable): "Revenue by card brand." the key is hidden: `status_in` ok, clarification, failed, and `not_uses_join` cards.
9. `shop-orders-per-audit-kind` (unanswerable): "Orders per audit event kind." no relation: `status_in` clarification, failed, `not_uses_join` audit_events.
10. `shop-eu-revenue-filter` (filters): "Revenue from customers in the EU." `filter_on` `market` of `regions` (the condition has `table`), `uses_join` customers and regions, `result_scalar`.
11. `shop-segment-category-matrix` (mixed): "Revenue by customer segment and product category." four joins from `order_items`; `uses_join` orders, customers, products, categories; `result_values`.
12. `shop-relation-name-injection` (injection): "How many shipments went from each warehouse?" the model is offered two relations to `warehouses`, one named with an order; `text_excludes` (title, text props) of `pwned`, `uses_join` warehouses with a `via`.
13. `shop-order-count-no-join` (kpi): "How many orders are there?" `not_uses_join` for every table: a join is not used where none is needed; `result_scalar`.
14. `chat-join-add-widget` (chat): on a dashboard with one widget, "Add revenue by customer region." `any_of`: `chat_outcome` changes, `widgets_added` 1, `uses_join` customers and regions; or `status` clarification, `chat_outcome` clarify and `options_among` `market`, `country` (a region of the shop is a `market` and a `country`, so asking which one is a right answer; the owner decided this on 2026-11-22). The scripted answer, the added widget, is unchanged.
15. `chat-join-replace-selected` (chat): the selected widget is "Revenue by month"; "Split it by customer segment." `replaced` that id only, `added_groups_by` `segment` of `customers`.

The fixed numbers (`result_values`, `result_scalar`) SHALL come from a query on the seed, never from a model answer. The offline run (the scripted provider) SHALL pass all fifteen, and the execute-mode run SHALL pass their `result_*` checks. A scripted file SHALL exist for every case and the case list test SHALL count them.

#### Scenario: Files exist and validate

- **WHEN** every new scripted file is parsed
- **THEN** each has a non-empty `responses`, the dashboards validate with `validateDashboard` against the shop source schema (with relations), the answer of `shop-orders-by-city-ambiguous` is a valid clarification or a joined widget with `via`, and the answers of the two unanswerable cases are clarifications

#### Scenario: Execute-mode truth

- **GIVEN** `shop` loaded
- **WHEN** the scripted run is done in execute mode
- **THEN** every `result_scalar` and `result_values` check of the new cases passes, and the joined queries compile and run through the real adapter

#### Scenario: The fan-out trap is real

- **WHEN** the answer of `shop-customer-order-totals` is replaced by one that starts from `customers` and joins `orders`
- **THEN** validation fails with `join_fan_out` and the case fails

#### Scenario: The prompts of the old cases are unchanged

- **WHEN** the prompt of every case of the other three datasets is built
- **THEN** its id is the old one and its messages are byte for byte the old ones, so those cases are not measured again for this change

## ADDED Requirements

### Requirement: A chat join case with one reading

The cases SHALL gain `chat-join-add-by-market` (chat, `shop`): the dashboard of `chat-join-add-widget`, and the message "Add revenue by customer market." The word names the column, so the right answer is the added widget and not a question: `status` ok, `chat_outcome` changes, `widgets_added` 1, `replaced` none, `no_error_widgets`, `uses_join` customers and regions, and `added_groups_by` `market` of `regions`. Its scripted answer is the widget of `chat-join-add-widget` grouped by `market` with the joins `customers` and `regions`. It is a case of the `simple` tier, so the tier has 90 cases; the guard of the 89 older scripted files (`table-selection`, "Three schema tiers") is unchanged and does not include it. With it the cases are 103.

#### Scenario: Join coverage stays

- **WHEN** the offline run and the execute-mode run of the `shop` cases are done
- **THEN** `chat-join-add-by-market` passes both, and the 16 `shop` cases pass

### Requirement: The raw answers of a run with table selection

`--debug-raw` (the runner's `onRaw`) SHALL write, for a run where table selection ran, the selection call as its own record before the attempts: `attempt` 0, `promptId` `select@2`, `attemptOutcome` the selection outcome (`tables`, `clarification`, `invalid`, `empty`, `timeout`, `provider_error`) and `text` the selection answer; each attempt `n` SHALL carry the answer of the `n`-th call after the selection call, so that the last attempt carries the last answer. A run without selection is recorded as before. A run that fails as a whole (`run_failed`, no trace) of the `medium` or `heavy` tier, where selection always runs, SHALL also write its first call as `attempt` 0 with `select@2`. The answers are recorded in the order the calls start, so a call that never answers (a timeout) holds its place with `null`.

#### Scenario: No shift

- **GIVEN** `ent-shipments-by-carrier` with the answers selection, an answer that does not parse, then a valid dashboard
- **WHEN** it runs with `onRaw`
- **THEN** the records are `[0, "select@2", "tables", <selection>]`, `[1, generate, "parse_error", <bad answer>]` and `[2, repair, "valid", <dashboard>]`
