## MODIFIED Requirements

### Requirement: The data package carries relations, plan scans and suggested SQL

`@paneloom/data` SHALL export, in addition to what `data-package` lists: the types `SchemaRelation` and `IndexAdvice`; `Schema.relations?: SchemaRelation[]` and `IntrospectOptions.relations?: boolean` (see `schema-introspection`); `PlanNode.fullScan?: true`, set by an adapter's `estimate` on a node that reads a table in full (Postgres: `Node Type` is `Seq Scan`; MySQL and MariaDB: `access_type` is `ALL`, a full index scan `index` is not one) and never otherwise; `Guard.nodes?: boolean` and the `nodes` of the `passed` `GuardEvent` (`{ result: "passed", nodes?: PlanNode[] }`) and of the `details` of a `too_expensive` `DataError`, present only when `guard.nodes` is `true` and then only for a plan that was read; the functions `indexAdvice` and the suggestion builders of `join-hints`; and `resolveJoins` is exported by `@paneloom/catalog`, not here.

The `Dialect` SHALL gain two optional members, `createIndex?(index: { schema: string; table: string; columns: readonly string[]; name: string }): string` and `createView?(view: { schema: string; name: string; select: string }): string`. The Postgres dialect writes `CREATE INDEX CONCURRENTLY IF NOT EXISTS <name> ON <schema>.<table> (<columns>);` preceded by the comment line `-- Run this outside a transaction block.`, and `CREATE VIEW <schema>.<name> AS <select>;`. The MySQL dialect (also for MariaDB) writes ``CREATE INDEX `<name>` ON `<schema>`.`<table>` (<columns>);`` with no `CONCURRENTLY` and no comment line of its own, and ``CREATE VIEW `<schema>`.`<name>` AS <select>;``. Every identifier is passed through the dialect's `quote`. InnoDB creates an index for every foreign key, so the relations of MySQL and MariaDB have `childIndexed` true and `indexAdvice` gives no index for them; a refusal on those sources carries the `view` suggestion only. No member of an adapter, of a `Dialect` or of this package SHALL execute either text.

`DataErrorCode` SHALL gain `join_no_relation`, `join_ambiguous`, `join_fan_out`, `join_limit`, `join_alias` and `join_disabled`, each with a fixed message and the `path` of the offending value in `details`, and none whose message names a hidden column, a constraint or a table the query did not name. `CompileOptions` SHALL accept `maxJoins?: number` (an integer from 0 to 4, default 4).

#### Scenario: Nothing changes without joins

- **WHEN** `estimate` and `execute` are called for a query with no join and no `nodes` option
- **THEN** the results are equal to what they were before this change, and a `PlanNode` has no `fullScan` key unless its node reads a table in full

#### Scenario: A full scan is marked on MySQL and MariaDB

- **GIVEN** the plans recorded from MySQL 8.4, MariaDB 11.8 and MariaDB 10.11 for a joined query whose child table is read in full
- **WHEN** `estimate(..., { nodes: true })` is called
- **THEN** the child's node has `fullScan: true` and the parent read by its primary key has none

#### Scenario: A full scan is marked

- **GIVEN** a plan whose node is `Seq Scan` on `orders`, and another that is `Index Scan`
- **WHEN** `estimate(..., { nodes: true })` is called
- **THEN** the first node has `fullScan: true` and the second has none

#### Scenario: Nodes only when asked

- **WHEN** `execute` runs with `guard` and no `nodes`
- **THEN** the `passed` event and a `too_expensive` error carry no `nodes`
- **AND WHEN** `guard.nodes` is `true`
- **THEN** they carry them, and the answer of `execute` itself is unchanged

#### Scenario: Neither text can be run

- **WHEN** the package is searched for a call that sends the result of `createIndex` or `createView` to a connection, and `assertSingleSelect` is given each
- **THEN** there is none, and `assertSingleSelect` refuses both

#### Scenario: The conformance suite and the registry

- **WHEN** an adapter without `estimate`, without `relations` or without the `Dialect` members is registered
- **THEN** it still registers; a missing member means no guard, no relations and no suggestions for that adapter
