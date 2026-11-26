## MODIFIED Requirements

### Requirement: An alias does not name another column of its table

`issueCodes` SHALL gain `alias_shadows_column`. With `schema` and `requireReason`, a dimension or a measure with a `field` SHALL fail with it, at its `alias`, `received` the alias, when the alias differs from its `field` and equals another column of the table the reference reads, both lowercased. The message SHALL name both columns and the fix; for a relation key (design 1) it SHALL name the right field and not offer a rename, else it is `alias-shadow-guard`'s. A count with no field, a column of another table, a hidden column, and the `id` of a join aliased `<join name>_id` SHALL NOT trigger it.

#### Scenario: The measured answer

- **GIVEN** the shop schema and a model widget on `orders` joined to `customers` with the dimension `{ "field": "id", "alias": "customer_id" }`
- **WHEN** it is validated with `schema` and `requireReason`
- **THEN** the only error is `alias_shadows_column` at `/widgets/0/query/dimensions/0/alias` with `received` `customer_id`, and the message names `orders.id` and `customer_id`

#### Scenario: The repair gets the message

- **GIVEN** a scripted provider that answers the widget above, then the same widget with `{ "table": "customers", "field": "id", "alias": "customer_id" }`
- **WHEN** `generate` runs
- **THEN** the first attempt is invalid with `alias_shadows_column`, the repair prompt holds its message, and the result is ok

#### Scenario: Honest and cross-table aliases pass

- **WHEN** a dimension is `orders.customer_id` as `customer_id`, or `customers.name` as `customer`, or `regions.market` as `region` while the base table has a `region` column, or a count with no field is aliased `id`
- **THEN** none gives `alias_shadows_column`

#### Scenario: A measure is checked too

- **WHEN** a measure is `{ "agg": "count", "field": "id", "alias": "customer_id" }` on `orders`
- **THEN** the error is `alias_shadows_column` at `/widgets/0/query/measures/0/alias`

#### Scenario: Case-insensitive

- **GIVEN** a table with the columns `ID` and `CustomerID`
- **WHEN** a dimension is `ID` as `customerid`, then `CustomerID` as `customerid`
- **THEN** the first gives `alias_shadows_column` and the second does not

#### Scenario: A hidden column is not named

- **GIVEN** `orders.card_id` is hidden (not in the schema)
- **WHEN** a dimension is `orders.id` as `card_id`
- **THEN** there is no `alias_shadows_column`, and no message names `card_id` as a column

#### Scenario: Stored documents are unchanged

- **WHEN** the widget of the first scenario is validated without `requireReason`, or a stored dashboard holding it is loaded
- **THEN** there is no `alias_shadows_column`, and the result is the same as before this change

#### Scenario: Existing answers still validate

- **WHEN** every committed scripted answer and alternative of `packages/evals/scripted` is validated with its dataset's schema and `requireReason`
- **THEN** none gives `alias_shadows_column`, and the three `.wrong.json` answers of design 3 each give it

#### Scenario: A relation key gets the right fix

- **GIVEN** the shop schema and the measured answer, a dimension `{ "field": "id", "alias": "customer_id" }` on `orders` joined to `customers`
- **WHEN** it is validated with `schema` and `requireReason`
- **THEN** the message is `This groups by orders.id. For the customer use "field": "customer_id", or "table": "customers", "field": "id".`, and it does not contain "else" or "pick an alias"

#### Scenario: A measure on a relation key

- **WHEN** a measure is `{ "agg": "count", "field": "id", "alias": "customer_id" }` on `orders`
- **THEN** the message begins `This reads orders.id.` and has the same fix

#### Scenario: A column that is not a relation key keeps the old message

- **WHEN** the dimension is `suppliers.name` as `country`, or `metrics.host` as `cluster`, or `addresses.country` as `city`, or `orders.id` as `status`
- **THEN** the message is the one of `alias-shadow-guard`, offering to rename the alias

#### Scenario: The repair of the qwen run

- **GIVEN** a scripted provider that answers the widget of the measured answer (as a DataTable with `customer_id` in `columns`), then the same widget with `{ "table": "customers", "field": "id", "alias": "customer_id" }`
- **WHEN** `generate` runs
- **THEN** the repair prompt holds the relation-key message and not "pick an alias", and the result is ok; a provider that answers `cust_id` instead is not tested, the message no longer leads there

#### Scenario: The self-join of the billed run

- **GIVEN** the shop schema and a model widget on `employees` with `"joins": [{ "table": "employees", "as": "manager" }]`, the measure `{ "agg": "count", "field": "id", "alias": "headcount" }` and the dimensions `{ "table": "manager", "field": "id", "alias": "manager_id" }` and `{ "table": "manager", "field": "name", "alias": "manager_name" }`, ordered by `headcount` desc, limit 50, in a DataTable with props and assumptions (Sonnet, `shop-headcount-per-manager`)
- **WHEN** it is validated with `schema` and `requireReason`
- **THEN** there is no `alias_shadows_column` and the widget is valid
- **AND** a scripted `generate` run that answers this widget is ok after one attempt

#### Scenario: Only the join's own id under its own name

- **GIVEN** the same widget
- **WHEN** the first dimension is `{ "table": "manager", "field": "id", "alias": "department_id" }`, or `{ "table": "manager", "field": "name", "alias": "manager_id" }`, or the join is `{ "table": "employees", "as": "boss" }` and the dimension is `{ "table": "boss", "field": "id", "alias": "manager_id" }`
- **THEN** each gives `alias_shadows_column` at that dimension's alias, as before this change (the join name is its `as`, else its table, and the alias must be that name plus `_id`, compared lowercased)

#### Scenario: The original bug still fails

- **WHEN** the dimension `{ "field": "id", "alias": "customer_id" }` on `orders` joined to `customers` (no `table`) is validated
- **THEN** it gives `alias_shadows_column` with the relation-key message, as in "A relation key gets the right fix"

## ADDED Requirements

### Requirement: The message for assumptions inside props

An `unknown_key` issue whose key is `assumptions` directly under a widget's `props` (path `<widget>/props/assumptions`) SHALL have the message `Move "assumptions" out of "props": it is a key of the widget, beside "query" and "layout".`. Its `code`, `path` and place in the order SHALL be unchanged, and every other `unknown_key` SHALL keep `Unknown key "<key>".`.

#### Scenario: The answer of the billed run

- **WHEN** a dashboard's KpiCard has `"props": { "title": "Number of leads", "format": "number", "decimals": 0, "variant": "default", "polarity": "neutral", "assumptions": ["Counts every lead in the leads table by its id, which is unique."] }` and no widget-level `assumptions` (Sonnet, `crm-total-leads`)
- **THEN** the issues hold `{ code: "unknown_key", path: "/widgets/0/props/assumptions" }` with the message above

#### Scenario: Other unknown keys

- **WHEN** a widget's `props` has the key `colour`, or `props.columns[0]` has the key `assumptions`
- **THEN** each message is `Unknown key "<key>".` as before

#### Scenario: The repair gets the message

- **GIVEN** a scripted provider that answers the dashboard above, then the same with `assumptions` beside `query`
- **WHEN** `generate` runs with `GENERATE_ATTEMPTS` 1
- **THEN** the repair prompt holds the new message and the result is ok
