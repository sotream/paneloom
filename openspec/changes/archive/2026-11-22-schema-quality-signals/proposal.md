## Why

An eval investigation on 2026-11-21 (Haiku, Sonnet and Opus 5.5, 5 runs each) found two helpdesk cases that fail 0 of 5 on all three models:

- `hd-ticket-count` expects `count_distinct(ticket_no)` = 380 of 400 rows (every 20th ticket number repeats the one before it).
- `hd-avg-resolution-time` expects a filter `resolution_minutes > 0` (the column has `-1` placeholders).

The cause is not the models. Per column the model gets the name, the type, `nullable` and, above 20, `distinct`. It cannot know that a code column repeats or that a duration has negative values, so the best it can do is a plain `count(*)` and an `avg` over every row. The same happens in the app with a person's own data. The run-time data notes (`data-notes`: "Ticket no repeats: 400 rows, 380 distinct", "23 tickets have resolution minutes of 0 or less") tell the reader after the run. Nothing tells the model before it writes the query.

## What Changes

- **Data checks in introspection**: with a new option `signals: true`, Postgres, MySQL/MariaDB and CSV introspection adds, from one bounded read-only query per table:
  - per table, `rows`: exact up to 100 000; a bigger table is reported only as "more than 100 000" (`rows: 100000`, `rowsMore: true`), and no planner estimate is read or sent;
  - per id-like column (the existing `idLikeColumns` rule), `unique: true` when no non-null value repeats, or `duplicates: <n>` when the column is nearly unique (at least 90 % of its non-null values are distinct). A single-column primary key or unique index gives `unique: true` from the catalog, with no query;
  - per number column (not id-like), `hasNegative: true` and `hasZero: true`, read over at most the first 100 000 rows.

  These are counts and yes/no flags only, never a value, a minimum or a maximum. Hidden columns and columns whose names look personal get none. Views get none.
- **Cache**: the backend keeps the data checks of a source in memory for 5 minutes, so that generate, edit and chat do not repeat the bounded queries. The entry is dropped when the source is changed, its CSV is replaced, it is deleted or its schema is refreshed, and every entry is dropped when the privacy settings change.
- **Egress and Settings**: a new egress category `qualitySignals`, shown in Settings → Data & privacy as "Row counts and data checks: sent" or "not sent". It is on by default and has an admin switch "Send row counts and data checks" that asks first when the model is remote, as the other two privacy switches do. `describeEgress` reports it.
- **Prompt**: the schema block carries the fields above. Two shared rules (generate, edit and chat):
  1. When the request counts the things a table records and the column that identifies them lists `duplicates`, count distinct values of that column, and say so in an assumption.
  2. When a widget sums or averages a measure that cannot be negative by its meaning, and the column lists `hasNegative`, filter the negative values out and say so in an assumption. A measure that can be negative is kept, and the assumption says that negatives are included. Nothing is excluded without the assumption saying so.

  New prompt ids are used only when the schema block carries at least one of the new fields. With the setting off, every prompt is byte for byte what it is today.
- **Evals**: `seedSignals`, the static data checks of the four seeds, checked against introspection by `seeds.integration.test.ts`, so a static run sends the model what the app would. `paneloom-eval run --no-quality-signals` runs without them, and the report records `qualitySignals`. The two failing cases get an assumption check, and `hd-avg-resolution-time` also accepts `gte 0`, which selects the same rows on the seed.

## Capabilities

### New Capabilities

- `quality-signals`: which data checks are computed and how (bounds, timeouts, read-only), the setting, what Settings and the settings route say, and what the prompt carries.

### Modified Capabilities

- `model-prompt`: the two rules about repeated identifiers and negative measures (ADDED).
- `prompt-builder`: the prompt versions for a schema with data checks (ADDED, extends "Prompt ids and shapes", "The data blocks" and "Prompt versions for sources with relations").
- `model-provider`: "Egress" (MODIFIED; it also gains `categoryValues`, which the living text never listed).
- `eval-harness`: the static data checks of the seeds and the CLI switch (ADDED).

Archive order: no open change modifies any requirement this change modifies (the open `settings-screen` and `sources-api` deltas touch other requirements, and this change extends those capabilities through `quality-signals` instead of modifying them). The MODIFIED requirements are built on `main` at `3afcd1cc`, and this change can be archived before or after any open change.

## Impact

`packages/data` (the Postgres and MySQL introspections, `introspect-shared.ts`, `types.ts`, the conformance suite), `packages/model` (`prompt.ts`, `types.ts` `PromptId`, `egress.ts`), `packages/backend` (settings store migration, settings route, the generate, edit and chat introspection calls, the data-check cache), `packages/frontend` (Settings → Data & privacy), `packages/evals` (`schemas.ts`, runner, CLI, the two cases and their scripted answers, `seeds.integration.test.ts`), `docs/model.md`, `docs/security.md`, `docs/threat-model.md`, `CHANGELOG.md`. Every case is measured again on the new prompt ids, because in static mode every seed carries data checks. A billed run needs the owner's approval (tasks section 7).
