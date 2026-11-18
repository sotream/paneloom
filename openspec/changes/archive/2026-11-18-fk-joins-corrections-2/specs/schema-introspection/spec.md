## MODIFIED Requirements

### Requirement: Introspection can return the relations that joins may use

`IntrospectOptions` SHALL accept `relations: boolean` (default `false`, a non-boolean is `invalid_config`, like the other options). With `relations: true`, `introspect` SHALL add `relations: SchemaRelation[]` to the `Schema`; without it the key SHALL be absent, so the shape of "Schema shape" and every existing result are unchanged. `SchemaRelation` SHALL be `{ name: string, from: string, to: string, columns: { from: string, to: string }[], childIndexed: boolean }`: the constraint's name, the table that holds the key, the table it references, the key columns in constraint order, and whether `from` has an index whose leading columns are the key columns in that order (not partial, not an expression, valid).

For Postgres the relations SHALL be read in the introspection transaction, after the hidden flags are set, from `pg_constraint` (`contype = 'f'`, `conparentid = 0`) and `pg_index`, with no read of a user table. A foreign-key constraint SHALL be a relation if and only if all of these hold, and SHALL otherwise be left out without error and without trace:

- `from` and `to` are both in the namespace and in the returned `tables` (so each passed the table privilege filter and the table cap), both of kind `table` (not a view, a materialized view or a foreign table), and may be the same table;
- every key column of both sides is in its table's returned `columns` (so each passed the column privilege filter and the column cap) and none has `redacted: true`;
- the referenced columns are the table's primary key or a unique key (a Postgres foreign key always is; the check is made for every adapter by the shared module `relations.ts`);
- it has at most 4 key columns.

For MariaDB the same list applies with one more condition: a foreign key SHALL be listed only when the account has a table-level privilege (`SELECT`, `SHOW VIEW` or `REFERENCES`) on the child table. MariaDB's `information_schema` shows a foreign key only to such an account, so with column-level grants alone the key is not listed and nothing is said about it; no other catalog is read to find it, and what the account can see is never widened. MySQL and PostgreSQL list the keys whose key columns the account may read, as stated above.

At most 500 relations SHALL be returned, ordered by `from`, then `name`, in byte order. A constraint whose name is longer than 128 characters SHALL be left out. `relations.ts` SHALL hold the filter once (visibility, hidden, uniqueness, the caps, the order) over raw rows that each adapter supplies, so that the MySQL adapter uses the same code.

#### Scenario: The relations of the fixture

- **GIVEN** the conformance fixture with `orders.customer_id` referencing `customers.id` (constraint `orders_customer_fk`, an index on `orders(customer_id)`) and `orders.billing_id`, `orders.shipping_id` referencing `addresses.id` (no index)
- **WHEN** `introspect(conn, { relations: true })` is called
- **THEN** `relations` holds `{ name: "orders_billing_fk", from: "orders", to: "addresses", columns: [{ from: "billing_id", to: "id" }], childIndexed: false }`, then `orders_customer_fk` with `childIndexed: true`, then the shipping one like the billing one, in that order (by `from`, then `name`, in byte order)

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

#### Scenario: MariaDB, column-level grants only

- **GIVEN** a MariaDB account with `SELECT` on some columns of the child table (including the key column) and no table-level privilege on it, and the same account on MySQL and PostgreSQL
- **WHEN** relations are read
- **THEN** on MariaDB the key is not listed, with no error and no mention; on MySQL and PostgreSQL it is listed when its key columns are readable; and on MariaDB a table-level `REFERENCES` grant on the child table (it reads no data) makes it listed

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
