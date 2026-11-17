## ADDED Requirements

### Requirement: Introspection can return the relations that joins may use

`IntrospectOptions` SHALL accept `relations: boolean` (default `false`, a non-boolean is `invalid_config`, like the other options). With `relations: true`, `introspect` SHALL add `relations: SchemaRelation[]` to the `Schema`; without it the key SHALL be absent, so the shape of "Schema shape" and every existing result are unchanged. `SchemaRelation` SHALL be `{ name: string, from: string, to: string, columns: { from: string, to: string }[], childIndexed: boolean }`: the constraint's name, the table that holds the key, the table it references, the key columns in constraint order, and whether `from` has an index whose leading columns are the key columns in that order (not partial, not an expression, valid).

For Postgres the relations SHALL be read in the introspection transaction, after the hidden flags are set, from `pg_constraint` (`contype = 'f'`, `conparentid = 0`) and `pg_index`, with no read of a user table. A foreign-key constraint SHALL be a relation if and only if all of these hold, and SHALL otherwise be left out without error and without trace:

- `from` and `to` are both in the namespace and in the returned `tables` (so each passed the table privilege filter and the table cap), both of kind `table` (not a view, a materialized view or a foreign table), and may be the same table;
- every key column of both sides is in its table's returned `columns` (so each passed the column privilege filter and the column cap) and none has `redacted: true`;
- the referenced columns are the table's primary key or a unique key (a Postgres foreign key always is; the check is made for every adapter by the shared module `relations.ts`);
- it has at most 4 key columns.

At most 500 relations SHALL be returned, ordered by `from`, then `name`, in byte order. A constraint whose name is longer than 128 characters SHALL be left out. `relations.ts` SHALL hold the filter once (visibility, hidden, uniqueness, the caps, the order) over raw rows that each adapter supplies, so that the MySQL adapter uses the same code.

#### Scenario: The relations of the fixture

- **GIVEN** the conformance fixture with `orders.customer_id` referencing `customers.id` (constraint `orders_customer_fk`, an index on `orders(customer_id)`) and `orders.billing_id`, `orders.shipping_id` referencing `addresses.id` (no index)
- **WHEN** `introspect(conn, { relations: true })` is called
- **THEN** `relations` holds `{ name: "orders_billing_fk", from: "orders", to: "addresses", columns: [{ from: "billing_id", to: "id" }], childIndexed: false }`, the shipping one likewise, and `orders_customer_fk` with `childIndexed: true`, in that order

#### Scenario: Absent without the option

- **WHEN** `introspect(conn)` is called on the same schema
- **THEN** the result has no `relations` key and equals what it was before this change

#### Scenario: A composite key

- **GIVEN** a foreign key on `(a, b)` referencing a unique `(x, y)`, and an index on `(a)` only
- **WHEN** relations are read
- **THEN** `columns` is `[{ from: "a", to: "x" }, { from: "b", to: "y" }]` and `childIndexed` is `false`

#### Scenario: Not usable, not mentioned

- **GIVEN** a foreign key to a table the role cannot read, one whose key column the role cannot read, one with a hidden key column (default pattern or Settings), one from a view, one to another schema, and a partition's clone of a constraint
- **WHEN** relations are read
- **THEN** none of them is in the list, nothing in the result names them, and no error is raised

#### Scenario: A partial or expression index is not an index

- **GIVEN** the only index on the key column is partial, or on `lower(col)`, or invalid
- **WHEN** relations are read
- **THEN** `childIndexed` is `false`

#### Scenario: Caps

- **GIVEN** 501 relations
- **WHEN** relations are read
- **THEN** 500 are returned

#### Scenario: Read-only and cheap

- **WHEN** relations are read
- **THEN** the transaction is the same read-only one as the columns', two statements are added (`pg_constraint` and `pg_index`), and no user table is read

### Requirement: The group 2 view carries the relations the model may use

`toSourceSchema(sourceId, schema)` SHALL add `relations: { name, from, to }[]` to the source entry when `schema.relations` exists, in the same order, and SHALL add no key columns and no `childIndexed`. `SourceSchema` SHALL accept `relations?: Relation[]` on a source and `validateDashboard`/`validateWidget` SHALL use it (see `dashboard-validation`). When `schema.relations` is absent the source entry SHALL have no `relations` key and the result SHALL equal what it was.

#### Scenario: Mapping

- **GIVEN** a schema with the three relations above
- **WHEN** `toSourceSchema` is called
- **THEN** the source holds `relations` with `name`, `from` and `to` only, three entries, and no column name

#### Scenario: Without relations

- **WHEN** it is called with a schema that has no `relations`
- **THEN** the source has no `relations` key
