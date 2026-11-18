## Why

The requirement "Introspection can return the relations that joins may use" (`fk-joins`, corrected by `fk-joins-corrections`) says a foreign key is a relation "if and only if" its conditions hold, unconditionally. On MariaDB 10.11 and 11.8 that is not what a server lets an adapter see: `information_schema.KEY_COLUMN_USAGE` and `REFERENTIAL_CONSTRAINTS` list a foreign key only to an account with a table-level privilege (`SELECT`, `SHOW VIEW` or `REFERENCES`) on the child table, and `SHOW CREATE TABLE` is refused to an account with column grants only. Checked on MySQL 8.4 and MariaDB 10.11 and 11.8: MySQL lists the key to an account with column grants only; MariaDB does not. No other catalog tells such an account where a key points, and reading anything else would widen what it can see, so the adapter fails closed. The code already behaves this way; the text did not say it. A merged change cannot be edited, so it is corrected here.

## What Changes

- `schema-introspection`, "Introspection can return the relations that joins may use": for MariaDB a foreign key is listed only when the account has a table-level privilege on the child table; with column grants only it is not listed and nothing is said about it. MySQL and PostgreSQL are unchanged. A scenario for it.

## Capabilities

### Modified Capabilities

- `schema-introspection` (added by `fk-joins`, not yet archived): the requirement above.
