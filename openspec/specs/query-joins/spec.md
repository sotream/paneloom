# query-joins Specification

## Purpose
TBD - created by archiving change fk-joins. Update Purpose after archive.

## Requirements

### Requirement: QuerySpec can name joins and the table of a field

`querySpecSchema` (`@paneloom/catalog`) SHALL accept two more optional keys, in strict objects, and nothing else:

- `joins`: an array of at most 4 objects `{ table, as?, via? }`. `table` is a name (the existing `name` type, 1 to 128 characters). `as`, when present, matches the alias pattern (`^[a-z][a-z0-9_]{0,62}$`). `via`, when present, is a name. An empty array is valid and means no join.
- `table`, a name, on a measure that has a `field`, on a dimension and on every condition (every `op`). It is the name of the base table or of a join (`as`, else the join's `table`); absent means the base table. A `table` on a measure with no `field` (a `count` of rows) is not a structural error but SHALL be refused by the validator (`invalid_value` at `/measures/<k>/table`) and by the compiler (`invalid_query` at the same path).

No key `on`, `type`, `kind`, `condition`, `left`, `right`, `using`, `columns` or any other SHALL be accepted on a join (`unrecognized_keys`). A `QuerySpec` with neither key SHALL be valid exactly as before, and a stored dashboard without them SHALL validate and compile byte for byte as before. `DASHBOARD_VERSION` SHALL stay 2 and no migration SHALL be added. A Filter widget SHALL NOT carry `joins` or a `table` on a field (`invalid_value`, at the key).

#### Scenario: A query with a join

- **WHEN** `{ source, table: "orders", joins: [{ table: "customers" }], measures: [{ agg: "sum", field: "amount", alias: "revenue" }], dimensions: [{ field: "region", table: "customers", alias: "region" }], filters: [], orderBy: [], limit: 10 }` is parsed
- **THEN** it is valid

#### Scenario: No free-form condition

- **WHEN** a join is `{ table: "customers", on: "orders.customer_id = customers.id" }` or has `type: "inner"`
- **THEN** the result is `unrecognized_keys` at `/joins/0/on` (or `/joins/0/type`), in the schema and in the compiler

#### Scenario: Too many joins

- **WHEN** a query has five joins
- **THEN** the schema refuses it (`too_big`, `/joins`)

#### Scenario: Old documents

- **WHEN** every dashboard of `EXAMPLE_DASHBOARD` and of the reference fixtures is validated and compiled
- **THEN** all are valid and the compiled `sql` and `params` equal the golden file

#### Scenario: A count of rows has no table

- **WHEN** `{ agg: "count", alias: "n", table: "customers" }` is validated or compiled
- **THEN** the validator gives `invalid_value` and the compiler `invalid_query`, both at `/measures/0/table`

#### Scenario: A Filter does not join

- **WHEN** a Filter widget's query has `joins` or a dimension with `table`
- **THEN** the dashboard is invalid with `invalid_value`

### Requirement: resolveJoins builds and checks the join path

`@paneloom/catalog` SHALL export `resolveJoins(spec: { table: string; joins?: Join[] }, relations: readonly Relation[], options?: { maxJoins?: number })` where `Relation` is `{ name: string; from: string; to: string }` (`from` is the table that holds the key, `to` the table it references). It SHALL be pure, SHALL NOT modify its input, and SHALL return `{ ok: true, joins: ResolvedJoin[] }` with `ResolvedJoin = { name, table, parent, relation: Relation, depth }` (`name` the join's name, `parent` the name of the instance it is attached to, `depth` 1 for a join to the base) in attachment order, or `{ ok: false, issue }` with `issue` `{ code, path, message, allowed? }`. Both the validator and the compiler SHALL call it, and the compiler SHALL call it against the relations of the introspected `Schema`, never against the validator's answer.

The rules, in the order the checks are made:

1. **Count and names.** More than `maxJoins` (default 4, lowered by `QUERY_MAX_JOINS`) is `join_limit` at `/joins`; `maxJoins` of 0 with any join is `join_disabled`. A join name (`as`, else `table`) equal to the base table's name or to another join's name is `join_alias` at `/joins/<k>`. A reference whose `table` is none of the names is `unknown_table` at the reference (`/measures/<k>/table`, `/dimensions/<k>/table`, `/filters/<k>/table`).
2. **Attachment, in rounds.** Entries are processed in rounds in listed order. An entry attaches to an already attached instance `P` (the base first) when a relation has `from = P.table` and `to = entry.table` and, if the entry has `via`, `name = via`. Exactly one candidate attaches the entry. No candidate defers the entry to the next round. More than one candidate is `join_ambiguous` at `/joins/<k>` with the candidate relation names in `allowed` (at most 50). The order in which the entries are listed SHALL NOT change the result except for which instance of a table gets which name.
3. **No progress.** When a round attaches nothing and entries remain, each remaining entry is `join_fan_out` at `/joins/<k>` if some relation has `from = entry.table` and `to` the table of an attached instance (the join would go from one row to many; the message names the table to start from), else `join_no_relation` at `/joins/<k>` (this includes a `via` that names no candidate). `join_no_relation` SHALL NOT say whether a relation exists that was left out (hidden key, privilege).
4. **Depth.** An entry whose depth would exceed 3 is `join_limit` at `/joins/<k>`.

The join graph is a tree: each entry is attached by one relation to one earlier instance, so no cycle is expressible, a second relation between two attached instances is not used, and a cycle of relations in the database is never a cycle of joins. A self-join (`from = to`) attaches under another name and needs `as`. A composite key is one relation.

The relations given SHALL be many-to-one edges only. There is no way to ask `resolveJoins` for a one-to-many step.

#### Scenario: One join

- **GIVEN** relations `[{ name: "orders_customer_fk", from: "orders", to: "customers" }]` and base `orders`
- **WHEN** `joins: [{ table: "customers" }]` is resolved
- **THEN** the result is `[{ name: "customers", table: "customers", parent: "orders", relation: <that one>, depth: 1 }]`

#### Scenario: A chain in any order

- **GIVEN** relations orders to customers and customers to regions, base `orders`
- **WHEN** `joins` is `[regions, customers]` and then `[customers, regions]`
- **THEN** both resolve, `customers` before `regions`, `regions` at depth 2

#### Scenario: Two keys to one table

- **GIVEN** `orders_billing_fk` and `orders_shipping_fk`, both from `orders` to `addresses`
- **WHEN** `joins: [{ table: "addresses" }]` is resolved
- **THEN** the issue is `join_ambiguous` with `allowed` `["orders_billing_fk", "orders_shipping_fk"]`
- **AND WHEN** it is `[{ table: "addresses", via: "orders_billing_fk", as: "billing" }, { table: "addresses", via: "orders_shipping_fk", as: "shipping" }]`
- **THEN** it resolves, both attached to `orders`

#### Scenario: One to many is refused

- **GIVEN** a relation order_items to orders and base `orders`
- **WHEN** `joins: [{ table: "order_items" }]` is resolved
- **THEN** the issue is `join_fan_out` and the message says to start from `order_items`

#### Scenario: Many to many through a junction

- **GIVEN** relations post_tags to posts and post_tags to tags
- **WHEN** base `post_tags` with joins `posts` and `tags` is resolved, and when base `posts` with joins `post_tags`, `tags` is resolved
- **THEN** the first resolves and the second is `join_fan_out`

#### Scenario: A self-join

- **GIVEN** a relation `employees_manager_fk` from `employees` to `employees`, base `employees`
- **WHEN** `joins: [{ table: "employees" }]` is resolved, and when it is `[{ table: "employees", as: "manager" }]`
- **THEN** the first is `join_alias` and the second resolves with `name` `manager`, `parent` `employees`

#### Scenario: A cycle in the database

- **GIVEN** relations a to b and b to a, base `a`
- **WHEN** `joins: [{ table: "b" }, { table: "a", as: "a2" }]` is resolved
- **THEN** it resolves as a tree (`b` attached to `a`, `a2` attached to `b`), never a loop

#### Scenario: No relation

- **WHEN** a table with no relation to any attached table is joined, or `via` names a relation that does not connect them
- **THEN** the issue is `join_no_relation` and does not say whether the table is related some other way

#### Scenario: Limits

- **WHEN** a chain of four relations is joined (depth 4), or `maxJoins` is 2 and three entries are given, or `maxJoins` is 0 and one is given
- **THEN** the issues are `join_limit`, `join_limit` and `join_disabled`

### Requirement: A join never changes the rows of the base table

Every join that `resolveJoins` accepts SHALL be a many-to-one `LEFT JOIN` along one foreign key whose referenced columns are a primary or unique key, with every key column in the `ON`. For every `QuerySpec` that compiles, the rows the query reads from the base table, before grouping, SHALL be exactly the rows it would read with no `joins`, under the same conditions on base columns. In particular `count(*)` with joins SHALL equal `count(*)` without, and `sum`, `avg`, `min`, `max`, `count` and `count_distinct` of a base column SHALL be unchanged by the presence of a join. A condition on a joined column SHALL sit in `WHERE`, never in `ON`.

#### Scenario: Counts do not move

- **GIVEN** the conformance fixture with a table of 5 child rows, one of them with a `NULL` key, one with a key that has no parent row (constraints off), and a parent table
- **WHEN** `count(*)` and `sum(amount)` of the child are compiled and run with and without a join to the parent
- **THEN** the results are equal

#### Scenario: A condition on a joined column

- **WHEN** `region = 'EU'` on a joined table is added
- **THEN** the compiled `sql` has it in `WHERE`, and the rows that have no match are not in the result

### Requirement: Hidden columns apply to every joined table

A hidden column (`SchemaColumn.redacted`) of a joined table SHALL be unreachable as one of the base table is: the compiler SHALL refuse a reference to it as a measure, dimension or condition with `column_hidden` at the reference; `toSourceSchema` and `sourceSchemaOf` SHALL omit it, so the validator reports an unknown column; the prompt SHALL omit it; and the answer of no route SHALL mention it. A relation with a hidden key column on either side SHALL NOT be in `Schema.relations`, SHALL NOT be offered to the model or the validator, and SHALL fail to compile as `join_no_relation`. A column's hidden status SHALL be decided by the real table a join name stands for, never by the alias: `isHiddenColumn(table, column, hidden)` is called with the table. A joined table's columns SHALL otherwise follow the rules of a base table's (samples, category values, `PERSONAL`): the join adds no rule and removes none.

#### Scenario: A hidden column of a joined table

- **GIVEN** `customers.tax_id` hidden
- **WHEN** a query joins `customers` and groups by `tax_id` with `table: "customers"`
- **THEN** compile gives `column_hidden` at `/dimensions/0/field`, and the validator gives `unknown_column`

#### Scenario: A hidden key

- **GIVEN** `orders.card_id` hidden by the default pattern, referencing `cards`
- **WHEN** the relation list of the introspection is read, and `joins: [{ table: "cards" }]` is compiled
- **THEN** the list has no relation `orders` to `cards`, and compile gives `join_no_relation`

#### Scenario: An alias does not evade a table-qualified entry

- **GIVEN** Settings `redactColumns` has `customers.email` and the join is `{ table: "customers", as: "c" }`
- **WHEN** `email` with `table: "c"` is used
- **THEN** it is `column_hidden`

#### Scenario: A relation never reveals a hidden key

- **WHEN** a model-written query joins through a hidden key, and the answer, the issue list and every log line are read
- **THEN** none names the hidden column, its constraint, or says that a relation exists

### Requirement: Every place that matches a field by name knows its table

Code that finds a field by its name in a query (the details lines, the period of a date-range filter, the extras, the dashboard filters, the eval checks) SHALL key it by `(table, field)` with an absent `table` meaning the base table. A dashboard filter SHALL match a widget only by a column of the widget's base table; it SHALL NOT match a column of a joined table whose name happens to equal the filter's. The extras of a run (`runExtras`: data bounds, comparison, missing and non-positive counts) SHALL copy `joins` and the reference's `table` into each statement they build and SHALL test hiddenness with the reference's real table.

#### Scenario: Same column name in two tables

- **GIVEN** `orders.created_at` and `customers.created_at`, a widget on `orders` joined to `customers` with a measure on `customers.created_at` (`table: "customers"`), and a date-range filter on `created_at`
- **WHEN** the widget is run with the filter
- **THEN** the filter's condition is on `orders.created_at` only, and the extras' statements read `customers.created_at` for the measure

#### Scenario: An extra is never the wrong column

- **WHEN** an extra is built for a measure on a joined column
- **THEN** its compiled `sql` has the join and the joined column, or the extra is skipped; it never reads the base table's column of the same name
