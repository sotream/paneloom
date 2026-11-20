## Why

Four slips in the (not yet archived) text of `fk-joins` and `mysql-adapter`, found by the tester's black-box tests (area 11) and while fixing three joins bugs. A merged change cannot be edited, so they are corrected here (spec only; the code does what this says).

1. **The order of the relations of the fixture.** The scenario "The relations of the fixture" lists billing, shipping, then `orders_customer_fk` "in that order", while the requirement says "ordered by `from`, then `name`, in byte order", which is billing, customer, shipping. The rule is right; the scenario is corrected.
2. **Base fields in query details.** The requirement writes "sum of orders.amount as revenue" while its own scenario "A joined grouping" writes "sum of amount as revenue". The scenario is right: a field of the base table stays unqualified (a query with no join must read as it always did); only a field of a joined table is written `<name>.<field>`.
3. **The period of a joined query.** "A two-bound filter on a bucketed field or on date bounds" let a `between` on `customers.created_at` become the period of a query bucketed on the base's `created_at` once the date bounds read as dates. Decided by the lead: the period is a two-bound filter on the same (table, field) as the time bucket, or a `between` with date bounds on the base table; a `between` on a joined field is the period only when that very field is bucketed.
4. **`database_missing`.** MySQL and MariaDB answer error 1044 (access denied to the database) to an account that has no privilege on a name, whether or not the database exists, and the adapter maps 1044 to `auth_failed` (it does not tell such an account that a database is absent). `database_missing` (1049) is what an account that may see the name gets. Checked against MySQL 8.4 and MariaDB 10.11 and 11.8: the reader account without rights gets `auth_failed`, the administrator gets `database_missing`. The code already does this; the text said `database_missing` for "a database that does not exist" without saying for whom.

## What Changes

- `schema-introspection`, "Introspection can return the relations that joins may use": the scenario "The relations of the fixture" lists billing, customer, shipping.
- `query-details`, "Query details name the joins and the table of a field": a base field is unqualified; the period rule; a scenario for the joined `between`.
- `mysql-adapter`, "Connect" and "Connection failures carry a reason", and `sources-api`, "Register a MySQL or MariaDB source" and "Test a MySQL or MariaDB connection": `database_missing` only for an account that may see the name; `auth_failed` otherwise; a scenario for the account without rights.

## Capabilities

### Modified Capabilities

- `schema-introspection` and `query-details` (added by `fk-joins`, not yet archived), `mysql-adapter` and `sources-api` (added by `mysql-adapter`, archived or not): the requirements above.
