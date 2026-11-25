## MODIFIED Requirements

### Requirement: An alias does not name another column of its table

`issueCodes` SHALL gain `alias_shadows_column`. With `schema` and `requireReason`, a dimension or a measure with a `field` SHALL fail with it, at its `alias`, `received` the alias, when the alias differs from its `field` and equals another column of the table the reference reads, both compared lowercased. The message SHALL name both columns and the fix. When the shadowed column is a relation key (design 1), the message SHALL name the right field and SHALL NOT offer to rename the alias; otherwise it is the message of `alias-shadow-guard`. A count with no field, a column of another table and a hidden column SHALL NOT trigger it.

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
