## Why

Task group 3 of `docs/spec.md` (section 9) builds the layer between a dashboard description and a real data source: how Paneloom talks to a database without ever being able to change it. The model emits a `QuerySpec`; this layer turns it into SQL that cannot do anything but read, runs it with a time limit and a row cap, and reports the result. Spec section 6 makes read-only a property enforced in more than one place; section 3.1 makes data sources a strategy with a shared conformance suite; section 3 puts CSV into a sandbox schema of a separate PostgreSQL database so that CSV and PostgreSQL share one adapter.

Everything here is a library with no network surface of its own, so it is checkable from the outside through its public exports and through a PostgreSQL server that the tests start themselves.

## What Changes

- A new package `@paneloom/data` (`packages/data`) with the `DataSourceAdapter` interface, `Capabilities`, a typed `DataError`, an adapter registry (the plugin point), shared result and limit types.
- A PostgreSQL adapter: read-only by construction (read-only session, read-only transaction per query, a fixed `search_path`, statement timeout, cancel, row cap, single parameterised statement), plus guidance and a check for a least-privilege role.
- Schema introspection that returns tables, columns, logical types and optional (redactable) sample values, and a mapper to the group 2 `SourceSchema`.
- The `QuerySpec` to SQL compiler: parameters only for values, identifiers quoted from the introspected schema and checked against it, a closed set of operators, aggregations and buckets, no raw SQL anywhere, and `assertSingleSelect`, a strict allow-list check of the produced SQL.
- The CSV loader: size, row, column and cell limits; encoding and delimiter detection; type inference; identifier sanitising; loading into a sandbox schema of a separate database; no cell is ever evaluated.
- The adapter conformance suite, exported so third-party adapters can run it, with a fixed dataset and an injection corpus.
- Read-only enforcement tests at every layer: the query language cannot express a write, forged SQL is refused before the database, the session and transaction are read-only, and the database role refuses writes independently.
- Test infrastructure: tests start and remove their own PostgreSQL containers named `pa-*`; a CI job runs them.
- `docs/data-sources.md`: role guidance, CSV rules, value mapping, error codes, how to write an adapter.

## Capabilities

### New Capabilities

- `data-package`: the package, exports, interface, `DataError`, registry, value and limit types.
- `postgres-adapter`: connecting, the read-only session, executing, timeouts, cancel, row cap, value mapping, role check.
- `schema-introspection`: introspection, type mapping, samples and redaction, `toSourceSchema`.
- `query-compiler`: `QuerySpec` to SQL, error codes, canonical SQL, `assertSingleSelect`, the injection corpus.
- `csv-loader`: parsing, detection, inference, sanitising, loading, dropping, guards.
- `adapter-conformance`: the exported suite, its checks, fixture and report.
- `read-only-enforcement`: the layered write-prevention scenarios.
- `data-testing`: containers, the split between unit and integration tests, CI.

### Modified Capabilities

None of the group 1 or group 2 specs is edited. The `data-package` spec states which scenarios of group 1 (`monorepo-skeleton`: the five-package list and the dependency edges) it amends; see `design.md`, open question 1.

## Impact

- New `packages/data` with source, tests and exports `.`, `./conformance`, `./testing`.
- New exact-pinned dependency `pg` (and `@types/pg`) in `@paneloom/data`; `@paneloom/catalog` as a workspace dependency (types and `querySpecSchema`).
- `docs/data-sources.md` (new). A new CI job `data`. No change to the backend, the image, the deploy files, or the catalog package.
- No new environment variable in the running service: nothing in group 3 is wired to an endpoint (group 6 does that).

## Out of scope

- Everything in groups 4 to 7: the model layer, prompts, evals harness and seed datasets, design-system components, application screens, API endpoints, the connection manager and its encrypted credential storage, rate limits and query budgets, the audit log, the threat model document.
- A second adapter. Postgres is the only one in the MVP; the conformance suite and the registry exist so others can follow.
- Joins, sub-queries, window functions, percentiles and raw SQL in `QuerySpec` (not expressible in the group 2 schema; `Capabilities.features` only reports what the dialect has).
- Multiple schemas per connection, foreign tables, cross-database queries.
- Anything that writes to a user data source. The CSV loader writes only to the sandbox database, with its own writer credentials, and is a separate code path from the adapter.
- Changes to the group 1 or group 2 packages, image, manifests or CI jobs.

## Honest limits

- The builder, the reviewer and the author of the hidden acceptance suite are one model family and can share a misreading of this change; the owner's reading is the real control.
- The injection corpus is a regression net, not a proof. The structural guarantees (parameters, quoted allow-listed identifiers, closed grammars, read-only transaction, role) are what protect, and the corpus checks that they hold.
- Integration tests need Docker and a pinned PostgreSQL image; `pnpm check` does not.
