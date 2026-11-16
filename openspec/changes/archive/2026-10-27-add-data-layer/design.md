## Context

Spec sections 3, 3.1, 4 and 6 set the shape: data sources are adapters behind one interface, the model never writes SQL, the connection is read-only "in more than one place", CSV goes through a Postgres sandbox schema. Group 2 delivered `QuerySpec`, `SourceSchema` and the validator in `@paneloom/catalog`. Group 3 adds the code that takes a validated `QuerySpec` to rows.

The threat model for this layer: the `QuerySpec` is untrusted (a model wrote it, possibly steered by data it read); the CSV file is untrusted; the user data source holds data that must not be changed or leaked beyond what the query asks; a third party may write an adapter and must be able to prove it behaves.

## Goals / Non-Goals

**Goals:** a write is impossible by construction and independently refused by the database; every value is a bound parameter; every identifier comes from the introspected schema; every query has a time and a row limit; CSV and PostgreSQL share one path; third parties can test their adapters.

**Non-Goals:** everything in `proposal.md` under "Out of scope".

## Decisions

1. **New package `@paneloom/data`.** Reason: the layer is needed by the backend (group 6), by the evals harness (group 4 runs expected `QuerySpec`s against seeded data) and by third parties writing adapters; none of them should pull in Fastify, and the conformance suite needs its own export path. It depends on `@paneloom/catalog` (types, `querySpecSchema`) and `pg`. Cost: the group 1 scenarios that list exactly five packages and exactly three dependency edges are amended by this change (`data-package` states how). The alternative, `packages/backend/src/data`, amends nothing but ties the layer to the service.
2. **Interface** (`DataSourceAdapter`, spec 3.1) with one change: `compile(spec, schema)` takes the introspected `Schema`, because identifiers must be checked against and quoted from it (spec 3.1 shows `compile(spec)` only). `connect`, `introspect`, `execute` are asynchronous; `compile` is synchronous and pure. `close()` lives on the `Connection`.
3. **One error type.** `DataError` with a closed list of codes (`dataErrorCodes`), a one-line message that never contains credentials, host names, SQL text or data values, an optional JSON Pointer `path` (into the `QuerySpec`), an optional `sqlState`. Errors are thrown (compile) or rejected (everything else), never returned.
4. **Read-only in layers** (spec section 6), each tested on its own: (L1) the query language has no write form; (L2) `compile` is the only producer of executable queries and `execute` refuses any `Compiled` it did not produce; (L3) `assertSingleSelect`, a strict allow-list check of the SQL text, runs again inside `execute`; (L4) the session is read-only (`default_transaction_read_only = on`) and every query runs in an explicit `BEGIN READ ONLY` transaction that is always rolled back; (L5) the database role is meant to be read-only, and the adapter reports when it is not (`roleWritable`). Extended-query protocol with parameters means the server rejects multiple statements as well.
5. **Session settings** are applied to every connection of the pool: read-only, `timezone` `UTC`, `search_path` `pg_catalog`, `application_name` `paneloom-source`, `idle_in_transaction_session_timeout` 60 s. `search_path` is `pg_catalog` only because every table is schema-qualified and every function the compiler emits lives there; it stops a function of the same name in a user schema from shadowing `sum` or `count`.
6. **Compiler grammar is closed.** The produced SQL contains only: `SELECT`, `FROM`, `WHERE`, `AND`, `GROUP BY` (by position), `ORDER BY`, `ASC`, `DESC`, `NULLS LAST`, `LIMIT`, `AS`, `DISTINCT`, `IS NULL`, `IS NOT NULL`, `ILIKE`, `= ANY`, `<> ALL`, `BETWEEN`, comparison operators, the functions `count`, `sum`, `avg`, `min`, `max`, `date_trunc`, the cast `::text`, double-quoted identifiers, `$n` parameters and decimal integers. Time buckets are a parameter (`date_trunc($n::text, ...)`), grouping is by position, so no string literal is ever written into the SQL. `assertSingleSelect` accepts exactly this grammar.
7. **Value mapping** (results are JSON values): integers and floats become numbers; `bigint` and `numeric` also become numbers, so values beyond 2^53 lose precision (accepted for dashboards, documented); non-finite floats become `null`; `date` becomes `YYYY-MM-DD`; `timestamp` and `timestamptz` become ISO 8601 UTC strings with milliseconds and `Z` (a `timestamp` without zone is read as UTC); `boolean` stays boolean; every other type is its PostgreSQL text form as a string; `NULL` is `null`.
8. **Introspection** reads `pg_catalog` for one namespace (default `public`), only objects and columns the role may `SELECT`, tables sorted by name in byte order, columns in table order. Logical types are those of group 2 (`number`, `text`, `boolean`, `date`, `timestamp`, `other`); `nativeType` carries the exact PostgreSQL type. Sample values are off by default (spec section 6: nothing leaves the database unless asked), are limited to 10 per column, never collected for `other` columns and for columns whose name looks sensitive, and can be redacted by the caller.
9. **CSV pipeline** is two steps: `analyzeCsv` (pure: bytes to encoding, delimiter, columns, types, rows, with all limits) and `loadCsv` (one transaction on a writer connection to the sandbox database: schema, marker comment, table, rows, optional grant). The sandbox database is chosen by the caller and must not be the internal store (a database that has `public.schema_migrations` is refused). The reading adapter uses a different, read-only role. Type inference looks at the whole file. Names are ASCII `[a-z0-9_]` only; the original header is kept as `label`.
10. **Conformance suite** is a function returning a report, not a test-runner plug-in, so it works with any runner. The subject provides setup for the fixed dataset and optional hooks for blocking queries (timeout, cancel) and for a write attempt.
11. **Test-only unsafe helper.** `unsafeExecuteForTests` exists only under `@paneloom/data/testing`. It runs given SQL through the real session setup so the lower layers (read-only transaction, role) can be tested without the upper ones. The main entry exports no function that accepts SQL except `assertSingleSelect`, which only inspects it.
12. **Tests start their own PostgreSQL** (`docker run`, container name `pa-data-<random>`, image pinned by digest as in `deploy/compose.yaml`) and always remove it. `pnpm check` runs only tests that need no database.
13. **Toolchain** as in group 1 (Node 24, TypeScript strict, Vitest, ESLint, exact pins). Runtime dependency added: `pg`. No CSV or SQL parsing library: both grammars here are small and closed, and a dependency would widen the attack surface.

## Risks / Trade-offs

- `bigint`/`numeric` as JS numbers can lose precision for very large values; the alternative (strings) makes every chart consumer convert. Documented.
- A strict SQL allow-list will reject legitimate SQL if the compiler grows; every new construct needs a matching, reviewed addition to `assertSingleSelect`. That friction is intended.
- `search_path = pg_catalog` breaks operators of types defined in extension schemas (for example `citext`) in filters. Such columns map to `other` or `text` and are rare; revisit when a user hits it.
- Whole-file type inference needs the file in memory (limit 50 MiB by default).
- The injection corpus can only show the absence of known failures.

## Open questions

Each is answered with a default; it changes on the owner's word.

1. Package location. Answer: new `packages/data` (decision 1). If the owner prefers zero amendments to the group 1 acceptance scenarios, the fallback is `packages/backend/src/data` with the same exports under subpaths of the backend package; nothing else in this change would move.
2. `compile(spec)` in spec 3.1 versus `compile(spec, schema)`. Answer: `compile(spec, schema)`.
3. Is `QuerySpec.source` used by the adapter? Answer: no. It routes to a connection; the caller does that. The compiler ignores it.
4. One schema (namespace) per connection. Answer: yes, configured as `schema` (default `public`); table names are unqualified; multi-schema is later.
5. Which relations count as tables. Answer: tables, partitioned tables, views and materialized views; foreign tables are excluded.
6. Result row shape. Answer: array of objects keyed by output alias; column metadata (alias, kind, logical type) separate.
7. Column order of results. Answer: dimensions first, then measures, each in the order given.
8. Row cap versus `QuerySpec.limit`. Answer: both apply; `truncated` is true only when rows were dropped by the cap, not by the `QuerySpec` limit.
9. Defaults for limits. Answer: `timeoutMs` 15000 (1 to 600000), `maxRows` 10000 (1 to 100000), both exported as `defaultLimits`.
10. Sample values. Answer: off by default, at most 10, none for `other` columns, none for columns matching the default sensitive-name list unless `redactDefaults: false`.
11. Case-insensitive matching. Answer: `contains` and `starts_with` are case-insensitive (`ILIKE`) with `%`, `_` and backslash in the value escaped, so they match literally.
12. NULL handling in `not_in`. Answer: rows with `NULL` in the column are not returned (SQL semantics of `<> ALL`).
13. Ordering of `NULL`s. Answer: always last (`NULLS LAST`), in both directions.
14. Fractional values against integer columns. Answer: not caught by the compiler (the logical type is `number`); the database refuses and `execute` reports `execution_failed`.
15. CSV: header row. Answer: always the first row; headerless files are not supported.
16. CSV: identifier alphabet. Answer: ASCII only; accents are stripped, other scripts become `column`, `column_2`; the original header is kept as `label`.
17. CSV: encodings. Answer: UTF-8 (with or without BOM), UTF-16 with BOM, and windows-1252 as the fallback when the bytes are not valid UTF-8.
18. CSV: null and boolean spellings. Answer: an empty cell is `NULL`; booleans are `true`/`false`/`yes`/`no` in any case; `1`/`0` are integers.
19. CSV: default limits. Answer: 50 MiB, 1,000,000 data rows, 200 columns, 65,536 bytes per cell.
20. CSV: dataset identity. Answer: the caller supplies `datasetId` (`^[a-z][a-z0-9_]{0,31}$`); the schema is `csv_<datasetId>`; loading an existing id fails; there is no overwrite.
21. Dropping datasets. Answer: only schemas that carry the sandbox marker comment can be dropped.
22. Container image for tests. Answer: the PostgreSQL 17 image pinned by digest already used in `deploy/compose.yaml`.
23. CI. Answer: a new job `data` runs the integration tests of `@paneloom/data` on the runner's Docker; the existing jobs are unchanged.
24. Group 1 acceptance scenarios amended by this change: "Packages" (five to six), "Declared edges" (add `data -> catalog`) and the matching package-count wording. Answer: the orchestrator updates the group 1 tests (then in a separate acceptance repository, now `packages/backend/test/repo.test.ts`); the fallback in question 1 avoids it.
