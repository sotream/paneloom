## ADDED Requirements

### Requirement: MySQL and MariaDB sources are in the threat model

`docs/threat-model.md` SHALL name MySQL and MariaDB sources in its trust boundary "service to a data source" and SHALL add rows to its table of threats, each with a control and an evidence path that exists: a write through a MySQL or MariaDB source (the five layers, and that the read-only transaction alone does not stop `INTO OUTFILE`, locks, user variables and temporary tables, so the SQL text check and the account check do); a hostile or compromised MySQL server that asks the client for a local file (the `LOCAL_FILES` flag removed, no `infileStreamFactory`, the test with a hostile server); the second SQL dialect in the SQL text check (the allow-list and its one test per class); a connection string that sets driver options (only `sslmode` is read, every other parameter is refused, the driver is given explicit options); and the supply chain row, which names `mysql2` and its direct dependencies. Its "Not covered" bullet on the probe SHALL say "PostgreSQL, MySQL or MariaDB host" and that the reasons also tell whether a host speaks the MySQL protocol and requires TLS. `docs/security.md` SHALL say that the five layers hold for MySQL and MariaDB with the differences above, that a MySQL or MariaDB account that can change data is refused with the grants it is refused for, and that the model sees the same things for every source type.

#### Scenario: Rows

- **WHEN** the table of `docs/threat-model.md` is parsed
- **THEN** it has a row for each threat above, and no cell of "Control" or "Evidence" is empty

#### Scenario: Evidence exists

- **WHEN** every repository path named in an "Evidence" cell is resolved
- **THEN** each exists, and the evidence of the new rows names `packages/data/test/mysql-readonly.integration.test.ts`, `packages/data/test/mysql-check-sql.test.ts`, `packages/data/test/mysql-hostile-server.test.ts`, `packages/data/test/mysql-grants.test.ts` and `packages/data/test/mysql-conformance.integration.test.ts` (the names of the test files of the implementation)

#### Scenario: The probe

- **WHEN** the "Not covered" section is read
- **THEN** the probe bullet says PostgreSQL, MySQL or MariaDB
