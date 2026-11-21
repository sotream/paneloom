## Context

The model writes a query from the schema block alone. It has no way to tell that `ticket_no` repeats or that `resolution_minutes` holds `-1`. The run-time data notes (`data-notes`, `packages/backend/src/api/run-extras.ts`, `repeats` and `nonPositive`) find exactly these flaws, but only after the query has run, and they show them to the reader, not to the model. This change gives the model the same kind of fact before it writes the query, as counts and flags, never as values.

What the code has today:

- `distinct` per column: first `pg_stats.n_distinct` or MySQL `STATISTICS.CARDINALITY`, then an exact count bounded at 51. It is sent to the model only above 20 (`prompt.ts:296`), under the egress category "schema", with no switch of its own.
- `idLikeColumns(table, hidden, skip)` (`packages/data/src/id-like.ts`): `text` or `number` columns named `id`, `uuid`, `*_id`, `*_uuid`, `*_no`, `*_num`, `*_number`, `ticket|order|invoice_(ref|code|no|id)`. It never returns a hidden or `PERSONAL` column, and returns at most 3 (`MAX_ID_COLUMNS`).
- `describeEgress` has `{ schema, request, samples, categoryValues }`. The settings store has `include_samples`, `redact_columns` and `category_values`.

## Goals / Non-Goals

Goals: give the model enough to count an identifier that repeats and to leave out negative placeholders of a measure that cannot be negative, and to say so. Do this for every source type, within a fixed time budget, read-only, and with a switch that restores today's prompt exactly.

Non-goals: no minimum, maximum, average, percentile, histogram or outlier flag (the 99999 outlier of the helpdesk seed is not addressed; `hd-avg-resolution-time` expects it to be included). No value of any row. No signals for views. No planner estimate of a row count. No cache of the rest of the introspection.

## Decisions

### 1. What is computed

One read-only query per table, in the introspection transaction that is already read-only, in its own savepoint (Postgres) and with the statement time limit that the distinct counts use (`statementTime` on MySQL):

```sql
SELECT count(*) AS n,
       count(c1) AS c1_n, count(DISTINCT c1) AS c1_d,        -- id-like columns, only when the table is small enough (below)
       bool_or(c2 < 0) AS c2_neg, bool_or(c2 = 0) AS c2_zero -- number columns; MySQL: max(c2 < 0) = 1
FROM (SELECT c1, c2 FROM ns.t LIMIT 100001) AS s
```

- **`rows`**: when `n` ≤ 100 000, `rows` = `n`, exact. Otherwise `rows` is `100000` with `rowsMore: true`, which means "more than 100 000" (the owner's decision of 2026-11-21). This is bounded like `distinct` at 51. No planner estimate is read or sent, so the size of a big table never leaves the machine, MySQL `TABLE_ROWS` stays unread and `mysql-introspection` does not change.
- **Uniqueness**: only for the columns that `idLikeColumns(table, hidden)` returns. It is counted in the same bounded query and kept only when `n` ≤ 100 000, so a uniqueness seen on a cut of a bigger table is never reported. The `count(DISTINCT)` over at most 100 001 rows stays inside the 2-second limit. With `nn` non-null values and `d` distinct ones: `unique: true` when `d = nn`; `duplicates: nn − d` when `d < nn` and `d ≥ 0.9 × nn`; nothing otherwise. Below 90 % distinct, the column is not an identifier of these rows but a reference to other rows (`orders.customer_id`), and a count of "duplicates" would mislead. Any column that is the only column of the primary key or of a valid, non-partial unique index (`pg_index`, MySQL `STATISTICS.NON_UNIQUE = 0` with a single column) gets `unique: true` from the catalog with no query, as long as it is not hidden and not `PERSONAL`. Big tables get it too.
- **Negative and zero**: for `number` columns that are not id-like, not hidden and not `PERSONAL` (salary, income, lat and lon are on that list), at most 20 per table in schema order. `hasNegative: true` and `hasZero: true` are set only when they are true. Over a table above 100 000 rows they are read over the first 100 000 rows: a `true` is still a fact, and a missing flag means none was found. Only `true` is sent, because the rules act only on `true`, and a `false` on a sample would claim more than was looked at.
- **Budget**: at most 40 tables in schema order (`kind` `table` and `materialized_view`; a `view` is skipped because counting it runs its query), 2 seconds per statement, 8 seconds in all. A table whose query fails or times out gets only what the catalog gives (its unique keys) and no `rows`. Introspection never fails because of a data check. The worst case adds 8 seconds to an introspection that builds a prompt. It runs only on the generate, edit and chat paths, which already wait seconds for the model, never on the schema route or on a widget run, and the cache below makes it at most once per source every 5 minutes.

### 1a. Cache

The backend keeps the data checks of each source in memory, per process, for 5 minutes (the owner's decision of 2026-11-21). The key is the source id with the hidden-column list and the redaction defaults. It holds only the data-check fields, never a value, and is never stored. A generate, edit or chat call within the 5 minutes reuses the entry. The rest of the schema is still introspected each time, as today, so a new or dropped column shows at once, and the cached fields are merged onto it by name. An entry is dropped when the source is changed, its CSV is replaced, it is deleted or its schema route is read again (the refresh of the source screen). All entries are dropped when the settings change `qualitySignals`, `redactColumns` or `categoryValues`. It holds at most 200 sources, the oldest dropped first. Five minutes is long enough to cover a chat session's turns and short enough that a reloaded table is seen soon. Data that changes within the 5 minutes can give stale checks for that time, and the refresh drops them.

### 2. Privacy and egress: a category of its own, on by default

Section 6 of `docs/spec.md` says Settings shows where each category of data is processed. These facts are not values, but they are read from the rows, and a row count can be business information (how many customers). They therefore get their own line and their own switch, like category values, and are not folded silently into "Table and column names".

- `describeEgress(provider, { includeSamples, categoryValues, qualitySignals })` → `categories.qualitySignals`.
- Settings → Data & privacy, "Where your data goes": "Row counts and data checks: sent" or "Row counts and data checks: not sent", followed by the sentence "How many rows each table has, whether an id column repeats, and whether a number column has negative or zero values. Counts and yes or no only, never a value. Never from hidden columns or columns that look personal." An admin has the switch "Send row counts and data checks" with the same sentence as help. Turning it on with a remote model asks first ("Send row counts and data checks to <target>?"), as the owner decided on 2026-11-16 for the other privacy switches.
- **On by default everywhere**, new and upgraded installations, local or remote model, with no special upgrade path (the owner's decision of 2026-11-21: a pilot with no real users yet). The reason: the facts are counts and booleans, which is less than the category values that already go out by default, and without them the model silently computes a wrong number (5 % too many tickets, or an average pulled down by `-1`). An admin who does not want a table size to leave the machine turns the switch off, or hides a column.
- **Off means today's prompt**: no introspection query is run for the checks, no field is in the schema block, and the prompt ids and messages are exactly the current ones.
- `distinct` stays where it is (category "schema"). Moving it would change the prompt with the switch off and break the byte-for-byte promise.

### 3. Prompt

The schema block gains, per table, `"rows"` (and `"rowsMore": true`) after `"kind"`. Per column it gains, after `"nullable"` and `"distinct"`, `"unique": true` or `"duplicates": <n>`, then `"hasNegative": true` and `"hasZero": true`. The fields count toward the character budget and are cut with their table. A hidden column carries none.

Two lines in `sharedRules`, after the Filter rule (so generate, edit and chat have one text), plus one example from another domain. The intended wording:

- `- A table may list "rows" (its row count; "rowsMore": true when it has more than that). An identifier column may list "unique": true, or "duplicates": <n> when <n> rows repeat a value of another row. When the request counts the things a table records ("how many bookings", "number of visits"), count them by the column that identifies them: a column named after the thing (booking_no for bookings) before a plain id, which counts rows. When that column lists "duplicates", use count_distinct of it, not count, and say in an assumption that a repeated value is counted once. When it lists "unique": true, count rows.`
- `- A number column may list "hasNegative": true or "hasZero": true. When a widget sums or averages a column that by its meaning cannot be below 0 (a duration, an age, a quantity, a price, an amount paid, a count) and it lists "hasNegative", add the filter { "field": <column>, "op": "gte", "value": 0 } and say in an assumption that negative values are left out as placeholders or errors. A column that can be below 0 by its meaning (a balance, a profit, a change, a temperature) is kept whole, and an assumption says that negative values are included. When a widget averages a column that lists "hasZero", an assumption says whether rows with 0 are included. Never leave rows out without an assumption that says so.`
- Example from another domain: `- Example from another domain: in a library, "how many loans?" with loan_ref listing "duplicates": 12 is { "agg": "count_distinct", "field": "loan_ref" } with the assumption "A loan reference that appears twice is counted once."; "average days late" with days_late listing "hasNegative" filters days_late gte 0 and says "Negative days late are left out as placeholders."`

The filter is `gte 0`, not `gt 0`: the rule leaves out what is negative and nothing else. A zero can be a real value, such as a ticket closed at once. `hd-avg-resolution-time` accepts `gt 0` and `gte 1` today. It gains `gte 0`, which selects the same rows on the seed (no `resolution_minutes` is 0) and gives the same `result_scalar`.

The rule is about meaning, not about the flag alone: a profit with negatives must stay whole. The assumption is required in both directions, which is the "never hide it silently" part.

**Versions.** The repository's pattern for the join prompts applies: new ids only when the schema block carries at least one new field after the hidden-column filter and the budget, and otherwise the same messages, ids and stats as today, pinned by the existing hash test. Two new tables:

- `signalPromptVersions` `{ generate: 9, repair: 9, edit: 9, "edit-repair": 9, chat: 7, "chat-repair": 7 }`, for no relations;
- `signalJoinPromptVersions` `{ generate: 10, repair: 10, edit: 10, "edit-repair": 10, chat: 8, "chat-repair": 8 }`, for relations.

Numbers 9 and 10 are used because 7 and 8 are taken by the join prompts. The join system message with signals is the join message plus the two lines. The plain one is the `@6`/`@4` message plus the two lines.

Rejected: one bump of every version regardless of the schema. It is simpler in code, but it would change the prompt with the switch off, so the switch would not give back today's behaviour.

### 4. Evals

`packages/evals/src/schemas.ts` gains `seedSignals: Record<DatasetName, { rows: Record<string, number>; columns: Record<string, { unique?: true; duplicates?: number; hasNegative?: true; hasZero?: true }> }>`. `rows` is keyed by table, and `columns` by column name, or by `table.column` for `shop`, as `seedDistinct` is. `schemaForCase` merges it unless `qualitySignals: false`. `seeds.integration.test.ts` loads each seed, runs `introspect(conn, { signals: true })` with the default redaction and compares the result with `seedSignals`, as it does for `seedDistinct` and `seedCategoryValues`. The seeds are small, so every `rows` is exact and none has `rowsMore`. Known helpdesk facts: `tickets` 400 rows; `id` unique (primary key); `ticket_no` `duplicates: 20`; `resolution_minutes` `hasNegative` (23 rows of `-1`), no zero. The other seeds' facts are taken from the loaded seeds by the implementer and pinned by the test.

`paneloom-eval run --no-quality-signals` sends no data checks, and the report records `qualitySignals: true | false`, as with `--no-category-values`. The two cases gain `assumptions_include`: `hd-ticket-count` the pattern `once|repeat|duplicate|distinct`, and `hd-avg-resolution-time` `negative|below 0|less than 0`. Their scripted answers are updated so the offline run still passes all 89.

## Risks / Trade-offs

- **The model applies the negative rule to a measure that can be negative.** The rule names both kinds and requires an assumption either way. No seed has a legitimately negative measure, so no case guards it. Adding one needs a seed change, and the owner keeps this as a noted risk.
- **Latency**: up to 8 seconds on the first prompt-building introspection of a big schema, then none for 5 minutes (the cache). On the seeds it takes a few milliseconds.
- **A cached check can be up to 5 minutes old.** The refresh of the source screen drops it.
- **"Nearly unique" at 90 %** is a heuristic: a 1:1 foreign key that rarely repeats (`shipments.order_id`) gets `duplicates`. That is true information, and the rule acts only when the request counts the things that column identifies.
- **Token cost**: a few fields per table, well under the character budget. Measured in the eval run (`tokens`).

## Migration

A store migration adds `settings.quality_signals boolean NOT NULL DEFAULT true`. Rollback: the column is ignored by older code, and the prompt ids `@9`/`@10`/`chat@7`/`chat@8` stay in `PromptId` for traces.
