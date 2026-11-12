## Context

`condition()` in `packages/data/src/compile.ts` writes `between` as `"c" BETWEEN $a AND $b`. `compile` already knows the logical type of every filter column (`types.filters[k]`: `number`, `text`, `boolean`, `date`, `timestamp`; `timestamptz` is `timestamp`). The validator accepts any ISO date or date-time string for a date or timestamp column. Both adapters that compile (Postgres, and CSV sources loaded into Postgres) use this function. `describe-query.ts` reads the spec, not the SQL, so the text is "from A to B" independent of the compilation.

## Decisions

1. **Rule.** The next day of a date-only value `d` is the calendar day after `d` as `YYYY-MM-DD`, by UTC date arithmetic (no time zone involved: 2025-02-28 gives 2025-03-01, 2024-02-28 gives 2024-02-29, 2025-12-31 gives 2026-01-01). On a column of logical type `timestamp`, with a date-only value (`^\d{4}-\d{2}-\d{2}$`): `lte d` is `"c" < $n` with the next day of `d`; `gt d` is `"c" >= $n` with the next day of `d` ("after the 28th" means from the 1st); `lt d` and `gte d` stay (right at midnight); `eq d` stays and is out of scope. For a filter `between [a, b]` on a column of logical type `timestamp`, when `b` is a string that matches `^\d{4}-\d{2}-\d{2}$` (date only), the condition is `"c" >= $1 AND "c" < $2` with `$1 = a` unchanged and `$2` = the calendar day after `b` as `YYYY-MM-DD`. `a` is not changed: a date-only start is midnight, which is what "from" means; a start that carries a time is used as written.
2. **What stays the same.** A `date` column keeps its operators (inclusive of the end day, correct). A value with a time (`2025-02-28T23:59:59`, `2025-02-28 12:00`) is used as written: the model named the instant. `lt`, `gte` and `eq` are never rewritten. A numeric `between` is untouched. All other operators are untouched.
3. **Last representable day.** `9999-12-31` has no next day in Postgres; the compiler keeps `BETWEEN`, `<=` and `>` as written for it (nothing lies after it). The validator already limits what is accepted; no new error is added.
4. **Parameters.** Every value stays a bound parameter (no value is inlined), so the read-only and injection properties do not change. The parameter list for a `between` is still two entries, in the order start, end-plus-one; `$n` numbering follows the existing counter (the two placeholders are used once each, in order, as before).
5. **Text and copy.** `describe-query.ts` and `copy.ts` are not touched: "period: created_at from 2025-02-01 to 2025-02-28" stays. Copy for AI shows the compiled SQL for reading, so it shows `>= '2025-02-01' AND < '2025-03-01'`; the note "The SQL below is for reading, not for running as is" already covers it, and this is what runs. The display SQL (`displaySql`) is a layout of the same tokens, unchanged.
6. **Where it applies.** One place, `condition()`, so the period, a bucketed dimension filter and any other `between`, `lte` or `gt` on a timestamp column get it. It needs the column type, which `compile` has: `condition` gets the type of the filter's column as a third argument.
7. **Tests.** Compile: SQL and params for a timestamp column with a date-only end (`2025-02-28` gives `'2025-03-01'`), a leap day, a year end, a date column (unchanged `BETWEEN`), an end with a time (unchanged), a numeric between (unchanged), `lte` and `gt` with a date-only value (`< next day`, `>= next day`) and with a time (unchanged), `lt`, `gte` and `eq` (unchanged), `9999-12-31` (unchanged), and one query with two filters to pin the placeholder numbers. Conformance corpus: a case on the fixture's timestamp column whose rows include one late on the end day, expecting it in the result (runs for every adapter). Text tests: `describeQuery` and `whatItShows` still say "to 2025-02-28" for a timestamp column.

## Risks / Trade-offs

- A dashboard that relied on the old (wrong) numbers now shows more rows on the last day. Accepted: the text always said the whole day.
- The compiled SQL differs from the spec's "between" wording; the note for reading covers it.

## Open questions

- `eq` with a date-only value on a timestamp column (it matches only midnight) is a separate question. Default: not changed here.
