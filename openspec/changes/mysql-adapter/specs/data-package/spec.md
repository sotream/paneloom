## ADDED Requirements

### Requirement: The MySQL adapter is part of the public API

`@paneloom/data` SHALL export `createMysqlAdapter`, `mysqlCapabilities`, the type `MysqlConfig` (`{ url: string, schema?: string, ca?: string, maxConnections?: number }`) and the type `Dialect`. `createAdapterRegistry()` SHALL register the Postgres adapter and the MySQL adapter (`type` `"mysql"`), and a type that is registered twice SHALL still be `invalid_config`. `unsafeExecuteForTests` of `@paneloom/data/testing` SHALL choose its implementation by the `adapterType` of the connection it is given and SHALL reject any other connection with `invalid_config`; it SHALL remain absent from the main entry.

#### Scenario: Exports

- **WHEN** the exports of `@paneloom/data` are listed
- **THEN** they include `createMysqlAdapter`, `mysqlCapabilities`, `MysqlConfig` and `Dialect`, and none of them runs SQL text

#### Scenario: Registry

- **WHEN** `createAdapterRegistry().types()` is called
- **THEN** it is `["postgres", "mysql"]`

#### Scenario: Testing entry

- **WHEN** `unsafeExecuteForTests` is called with a Postgres connection and with a MySQL connection
- **THEN** each runs through its own adapter's session setup, and a connection of any other type is rejected

### Requirement: An optional describeSession of the adapter interface

`DataSourceAdapter` SHALL have the optional member: Promise<SessionInfo>` SHALL return at least `role`, `serverVersion`, `roleWritable`, `roleCanChangeData` and `roleCanCreate`, plus fields that are specific to the adapter; the backend SHALL use it for the account check and the Test route instead of casting a connection to a driver class; an adapter that has none SHALL be treated as one that cannot be checked and the registration of a source of its type SHALL be refused. `estimate`, the other optional member, is specified by `query-cost-guard` and this change SHALL NOT define it. The registry's check of required members SHALL stay `connect`, `introspect`, `compile`, `execute`.

#### Scenario: Through the interface

- **WHEN** the account check of the backend is run for a PostgreSQL source and a MySQL source
- **THEN** both call `adapter.describeSession(connection)` and the backend source holds no import of `PostgresConnection` or of a MySQL driver class

#### Scenario: An adapter with no describeSession

- **GIVEN** a registered adapter of a type `fake` that has no `describeSession`
- **WHEN** a source of that type is registered
- **THEN** the answer is `422` `source_role_writable` with the message of the unverifiable form, and nothing is stored

### Requirement: The introspection rules are one module

The constants and functions that decide which columns are hidden, personal-looking, sensitive or category columns, the budgets of samples, category values and distinct counts, and the resolver of the introspection options SHALL live in one module that the Postgres and the MySQL adapters import. Moving them SHALL NOT change a pattern, a constant or a result of the Postgres adapter.

#### Scenario: No change

- **WHEN** the existing tests of `hidden.test.ts`, `category-values.test.ts`, `naming.test.ts`, `id-like.test.ts` and `introspect.integration.test.ts` run after the move
- **THEN** they pass unchanged
