## Why

A period such as February 2025 is written by the model as `between "2025-02-01" and "2025-02-28"`. On a `date` column that is right. On a `timestamp` or `timestamptz` column the compiler writes `"created_at" BETWEEN '2025-02-01' AND '2025-02-28'`, and Postgres reads the end bound as `2025-02-28 00:00:00`, so almost every row of the 28th is dropped. The Query tab, Copy for AI and the model's own wording all say "to 2025-02-28", so the numbers silently disagree with the text.

## What Changes

- **Compiler** (`packages/data/src/compile.ts`): on a `timestamp` column, with a date-only value (`YYYY-MM-DD`): a `between` compiles to a half-open range `"c" >= $start AND "c" < $nextDay` (end date plus one day, computed by the compiler); `lte d` compiles to `"c" < $nextDay`; `gt d` compiles to `"c" >= $nextDay`. A `date` column, a value that carries a time, and every other operator (`lt`, `gte`, `eq`, ...) compile as before.
- **Text stays human.** Query details, "What it shows" and Copy for AI keep "from 2025-02-01 to 2025-02-28" (the query spec is unchanged); only the SQL, which Copy for AI shows "for reading", reads `>= ... AND < ...`.
- No change to the query spec, the validator, the prompt or the dashboard version.

## Capabilities

### Modified Capabilities

- `query-compiler` (see `add-data-layer`): the compilation of `between` on a timestamp column.

## Impact

- `packages/data/src/compile.ts`, tests in `packages/data/test/compile.test.ts` and the adapter conformance corpus (`packages/data/src/conformance`), `CHANGELOG.md`; `docs` that describe the compiler if any mention `BETWEEN`.
- Results of existing dashboards change for the better: a period on a timestamp column now includes its last day. No migration.

## Out of scope

- `lt` and `gte` (already right at midnight) and `eq` with a date-only value on a timestamp column (a separate question).
- Time zones: a date-only bound on a `timestamptz` column is read in the session time zone, as the start bound is today. Not changed here.
- Changing what the model writes.
