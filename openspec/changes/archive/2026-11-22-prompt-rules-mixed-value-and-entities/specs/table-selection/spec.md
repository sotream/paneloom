## MODIFIED Requirements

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
