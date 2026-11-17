## Why

Roadmap item 3, owner-approved 2026-11-17: "FK joins + view hints: joins only along foreign keys that the schema declares, and a UI that suggests `CREATE VIEW` and `CREATE INDEX` text with a Copy button, never run by us."

A widget reads one table today (`QuerySpec.table`, `packages/catalog/src/schema.ts:41-49`; `compileQuery` writes `FROM <one table>`, `packages/data/src/compile.ts:156`). Real questions span tables: revenue by customer region, orders by product category, tickets by assignee's team. The person's only workaround is a view that someone with write access creates, and the model cannot see across tables at all. The query cost guard (`query-cost-guard`, merged and implemented; `estimate` and `nodes` in `packages/data/src/types.ts:60-64`) was built as the prerequisite for this change.

The decision that shapes everything (owner, fixed): the model never writes a join condition. The `QuerySpec` names tables; the code builds the join from the foreign keys the database declares, validates it, and refuses what it cannot prove safe. A join must never change the number of base rows, so an aggregate cannot be counted twice.

## What Changes

- **QuerySpec** (`query-joins`): an optional `joins` list (`table`, optional `as`, optional `via`) and an optional `table` on every field reference (measure, dimension, condition), naming the base table or a join. Both absent means every existing query and dashboard is unchanged. No `on`, no join type, no key column is expressible. Additive: **no dashboard version bump and no migration** (design 1).
- **Relations** (`schema-introspection`, `data-package`): the Postgres adapter reads foreign keys (`pg_constraint`) and whether the key columns have an index (`pg_index`) in the introspection transaction, and keeps only relations that are safe to use: both tables and every key column visible and not hidden, a unique referenced key, same schema. The model and the validator see only the many-to-one edges (`from` the table with the key, `to` the referenced table). The MySQL adapter fills the same type from `information_schema` later, as a hook (design 12).
- **Join path** (`query-joins`, `query-compiler`): one pure function, `resolveJoins`, in the catalog, used by the validator and by the compiler. Every join is many-to-one along one foreign key, always `LEFT JOIN`, attached by the code to exactly one earlier table; no cycle, no ambiguity (two foreign keys between the same tables need `via`), a self-join needs `as`, at most 4 joins and a depth of 3. A one-to-many step is refused with `join_fan_out`, which is the guard against double counting. The SQL check learns exactly one new form, `LEFT JOIN <table> AS <alias> ON <a> = <b> [AND ...]`.
- **Hidden columns per joined table** (`query-joins`, `dashboards-api`): a hidden column of a joined table is unreachable exactly as on the base table, a relation through a hidden key column does not exist for the model, the compiler or an error message, and every place that checks hiddenness by `query.table` learns the real table of a reference.
- **Cost guard** (`join-hints`, `data-package`): the guard's limits apply to joined queries unchanged (a run with joins is a run). When the plan reads a joined table's child side in full and its key has no index, the run answers with a hint. A refusal by cost or rows carries the same hint. A missing index never refuses by itself.
- **Suggested SQL** (`join-hints`, `widget-inspector`): `CREATE INDEX` and `CREATE VIEW` text built on the server from introspected names, shown read-only in the Query tab with a Copy button; nothing in Paneloom executes it or can.
- **Model** (`model-prompt`, `prompt-builder`): new prompt versions `generate@7`, `repair@7`, `edit@7`, `edit-repair@7`, `chat@5`, `chat-repair@5`, used only when the source has relations; every other prompt stays byte for byte. The schema block gains a compact `relations` list.
- **Evals** (`eval-harness`, `eval-checks`): a fourth seed `shop` with foreign keys, 15 offline cases with scripted answers, three new checks and two extended. The billed run is the lead's (tasks, section 10).
- **Configuration and metrics** (`runtime-configuration`, `metrics`): `QUERY_MAX_JOINS`, `QUERY_INDEX_HINT_ROWS`, `paneloom_join_hints_total{kind}`.
- **Security, support** (`threat-model`, `support-policy`): five threat rows; the support page says which sources can join.
- **Docs (with the implementation, not in this change):** `docs/api.md`, `docs/catalog.md`, `docs/data-sources.md`, `docs/model.md`, `docs/security.md`, `docs/threat-model.md`, `docs/operations.md`, `docs/configuration.md`, `docs/ui.md`, `docs/upgrade.md`, `docs/support.md`, `docs/eval-runs/fk-joins/`, `CHANGELOG.md`.

## Capabilities

### New Capabilities

- `query-joins`: the `QuerySpec` shape, `resolveJoins`, the rules (direction, ambiguity, limits, self-joins, composite keys, LEFT, where filters sit), hidden columns per table.
- `join-hints`: when a hint is raised, its shape, the index advice, the suggested SQL and its safety.

### Modified Capabilities

Every delta is an `ADDED` requirement, as `mysql-adapter` did and for the same reason: several merged and in-flight changes own the living text of these requirements, and a `MODIFIED` copy would conflict at archive. Each added requirement says which living requirement it extends.

- `schema-introspection`: relations, the `relations` option, the filters.
- `data-package`: `Schema.relations`, `PlanNode.fullScan`, `Guard.nodes`, the DDL members of the dialect, the new error codes, exports.
- `query-compiler`: join SQL, qualified columns, the extended SQL check, the injection corpus.
- `dashboard-validation`: the six join issue codes and the per-table schema-aware checks.
- `dashboard-migration`: a statement that joins need no version and no migration.
- `json-schema-export`: the generated files carry the new optional keys.
- `adapter-conformance`: join checks.
- `dashboards-api`: per-table hidden checks in the run, the copy route and the extras, `hints` in the run answer and the refusal, `QUERY_MAX_JOINS`.
- `sources-api`: the schema route does not return relations.
- `query-details`, `copy-for-ai`: a Joins line.
- `widget-inspector`: the Query tab section.
- `prompt-builder`, `model-prompt`: prompt ids, the relations block, the rules.
- `eval-harness`, `eval-checks`: the seed, cases, checks.
- `runtime-configuration`, `metrics`, `threat-model`, `support-policy`.

## Impact

- `packages/catalog` (schema, `joins.ts`, validator, details, issue codes, JSON Schema), `packages/data` (types, introspection, `relations.ts`, compiler, SQL check, plan, `suggest.ts`, conformance), `packages/backend` (config, introspection wiring, run, copy, extras, filters, schema route, metrics), `packages/model` (prompt, schema input, parse), `packages/evals` (seed, schemas, cases, scripted, checks), `packages/frontend` (Query tab, messages, API types), tests, docs. No migration of the internal store, no new endpoint, no new dependency, no new egress.
- Behaviour that changes with the defaults: a source with foreign keys offers joins to the model; a source with none, a CSV source and every existing dashboard behave and prompt exactly as before. `QUERY_MAX_JOINS=0` switches joins off.
- CI: no new job, service or workflow change; the existing `integration`, `data` and `evals` jobs run the new tests (Postgres only until section 9 of the tasks; CI is manual while Actions billing is off, #252).
- One more catalog query pair (foreign keys, indexes) per introspection that asks for relations (design 11).
- The code starts after the `mysql-adapter` change has landed through its group 2, because the compiler, `check-sql.ts`, `introspect-shared.ts` and the conformance suite are shared (tasks, ordering).

## Out of scope

- Free-form `ON`, join types chosen by the model, one-to-many and many-to-many joins in one query (design 3, open 1), joins across sources or schemas, joins to views, subqueries, a pre-aggregating join.
- Dashboard Filter widgets over a joined column (design 9, open 6) and Filter widgets with joins.
- Running or applying suggested SQL, in any form, now or later behind a flag.
- Showing the relation graph anywhere in the app (a diagram, the Data overview).
- MySQL implementation (a hook only; tasks group 9, after the MySQL change).
- `docs/spec.md`, `CLAUDE.md`, the archive and the merged changes are not edited; the owner updates the section 4 sketch when archiving.
