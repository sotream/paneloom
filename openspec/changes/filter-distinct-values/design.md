## Context

`compileQuery` (`packages/data/src/compile.ts`) writes `GROUP BY 1, 2, ...` only when `measures.length > 0 && dimensions.length > 0`. The catalog gives a `Filter` exactly one plain dimension and no measure, so its SQL is a plain `SELECT col FROM t LIMIT n`, and the canvas reads the distinct values out of those rows (`filterOptions`). The same compiler output, dimensions and no measure, is what a `DataTable` list of records uses.

## Decisions

1. **Not every measure-less query: only the Filter's.** A `DataTable` of records has a dimension per column and no measure, and its rows are records: two identical records are two rows, and the row count, the "repeats" note and the sort all assume that. `DISTINCT` for all measure-less queries would merge them and misstate the table. So the change is an option of the compiler, set by the callers that know the widget is a `Filter`, not a new rule of the query language.
2. **`DISTINCT`, not `GROUP BY`.** Both give one row per value. `SELECT DISTINCT "stage" AS "stage" FROM ... ORDER BY "stage" ASC NULLS LAST LIMIT $1` is shorter in Copy SQL and in the Query tab, and `DISTINCT` is already an allowed keyword of `check-sql`. A null stays one row (`DISTINCT` keeps one NULL), so the "(No <label>)" row still works. `ORDER BY` names the select alias, which `DISTINCT` allows.
3. **Interface.** `adapter.compile(spec, schema, options?: { distinct?: boolean })`; the option is ignored when the query has a measure (it already groups) or no dimension. Callers: the run and copy endpoints in `dashboards.ts` (`distinct: widget.component === "Filter"`) and the evals runner; `runExtras`' own single-row aggregates do not use it. The stored `QuerySpec` is not changed, so the validator, the catalog, the model's output and every golden stay as they are.
4. **`limit` keeps its meaning,** now "at most this many rows of the SQL", which for a Filter is values. The model's limits (1 to 10000) and the server's `queryMaxRows` apply as before.
5. **Model and prompt: no change.** The query the model writes is the same. Evals compare `QuerySpec`s, not SQL, so no golden changes and no billed run is needed. The runner executes the expected widgets on the seed; it passes the option for a Filter so what it executes is what the product runs.
6. **Audit and Copy SQL.** The audit row, `sql` in the run result, `displaySql` and Copy SQL carry the `SELECT DISTINCT` text, since they are the compiled SQL.

## Open questions

- A Filter with more distinct values than its `limit` (a user id column at limit 50) still loses values silently. The fix here is that repeated rows no longer use up the limit; showing "first 50 values" in the control would be its own change. For the owner: wanted?
