## Context (verified in the repository)

- `narrow(rows, alias, control, value)` (`packages/frontend/src/canvas/widgets.tsx`) filters fetched rows by the Filter's dimension alias; `rowsFor` in `canvas/index.tsx` applies it only when the target's result has that column. `applicable` counts those widgets for "Applies to N of M widgets".
- A Filter widget is `{ component: "Filter", props: { label, control: select | multiselect | date_range, targets?, variant? }, query }`; its query has one dimension (`field`, `alias`, no bucket), and a run of it returns the distinct values used as options.
- The run route (`packages/backend/src/api/dashboards.ts`) compiles the stored `widget.query`, takes one `source_queries` budget unit (`takeSourceQuery`) and writes one audit row; `runExtras` computes the counts, bounds and data-quality facts from `widget.query.filters`. The Copy route compiles the stored query and builds the text with `buildForAi`.
- The query spec's filters are AND-only: `eq`, `neq`, `gt`, `gte`, `lt`, `lte`, `contains`, `starts_with`, `in`, `not_in` (at most 100 values), `between` (two values), `is_null`, `is_not_null`. On a `timestamp` column a date-only `between`, `lte` or `gt` compiles to a half-open range (`fix-period-end-on-timestamps`).
- Hidden columns: Settings `redactColumns` (`col`, `table.col`, `*.col`) and the default redaction pattern `SENSITIVE` (`packages/data/src/postgres/introspect.ts`); `idLikeColumns` already applies both.
- Limits: `RATE_LIMIT_REQUESTS` (default 600 requests per minute per actor, per replica; any API call counts), `SOURCE_QUERY_BUDGET` (off by default; one unit per widget run per source per rolling hour; a refusal is `429 budget_exceeded` with `retry-after` and an audit row `rejected`). The frontend runs at most 4 widgets at once (`MAX_RUNS`) and shows a `429` as the widget's error with a rate-limit sentence.

## Decisions

### 1. The request

1. The body is optional. When present it SHALL be a JSON object with only `filters`, an array of at most 24 entries `{ filterId, value }`, no `filterId` twice. `filterId` SHALL be the id of a `Filter` widget of the stored dashboard. A malformed body, an unknown `filterId` or an invalid value answers `400` `invalid_filters` with the issues (`/filters/0/value`, ...), before anything runs and before a budget unit is taken.
2. **The value by control** (the client's choice of "All" is to leave the entry out; an empty value is ignored, not an error):
   - `select`: one string of at most 200 characters, or `null` for the rows that have no value;
   - `multiselect`: an array of 1 to 50 strings of at most 200 characters (an empty array is ignored);
   - `date_range`: `{ from?, to? }` with ISO dates `YYYY-MM-DD` (at least one, `from <= to` when both).
3. **The server reads the rest from the stored Filter widget:** the column is `query.dimensions[0].field`, the control is `props.control`, the targets are `props.targets`. The client never names a column, a table or an operator.

### 2. The condition

4. The value is converted to the column's type from the introspected schema: a `text` column takes the string; a `number` column takes the number (a string that is not a finite number is `type_mismatch`); a `boolean` column takes `true` or `false`; a `date` or `timestamp` column takes only a `date_range`. Any other pairing of control and type is `type_mismatch`.
5. The bound filters are `eq` (select), `is_null` (select with `null`), `in` (multiselect, at most 50 values) and, for `date_range`, `between` (both bounds), `gte` (only `from`) or `lte` (only `to`) with the date-only strings, so the date-only rule of `fix-period-end-on-timestamps` applies to a timestamp column unchanged. The bound filters are appended to the widget's own `filters`, and the result is compiled and run; the stored widget and its dashboard version are never changed. The compiler rejecting one is a bug of this code, answered as any compile rejection (`422 query_rejected`).
6. **Blank in a multiselect.** The query spec has no OR, so "(No value)" together with other values cannot be expressed. A `select` can filter to no value (`is_null`). A `multiselect` offers the values only; the option for no value is not offered. (The option list is built from the Filter's own result; the frontend drops the blank option for a multiselect.) This is a deliberate MVP limit (see the questions).
7. A dashboard filter on a column the widget's own query already filters is ANDed with it; the result may be empty.

### 3. Which widgets

8. For each filter in the request, a widget (never a `Filter` widget: its run ignores `filters` and reports none) is **skipped** with the first reason that holds, in this order:
   - `not_a_target`: the filter has `targets` and the widget's id is not in them (a widget is always the same source as its dashboard, so there is no other-source case);
   - `column_not_in_table`: the filter's column is not a column of the widget's table (`query.table`) in the introspected schema (matched by name; the table need not be the Filter's own table);
   - `column_hidden`: the column is hidden (Settings `redactColumns`, the default redaction pattern). The check is the one `idLikeColumns` uses, shared in `@paneloom/data`;
   - `type_mismatch`: the value cannot be converted to the column's type (decision 4).
   Otherwise it is **applied**. The column does not need to be in the widget's result.
9. A filter with an ignored (empty) value is neither applied nor skipped; it is not reported.

### 4. The result

10. The run result gains `dashboardFilters`: `{ applied: [{ filterId, field, text }], skipped: [{ filterId, reason }] }`, present only when the request had at least one filter with a value. `text` is a sentence for people built by the server from the Filter's label and the value: `Plan is Pro`, `Plan is one of Pro, Team`, `Plan has no value`, `Created is from 1 Jan 2026 to 26 Mar 2026`. It is the label as stored (text from the model or the data is rendered as text, never HTML).
11. `sql`, `displaySql` and `params` are those of the query that ran (the widget's own filters plus the bound ones), so the Query tab and the audit row show the truth. The widget's stored query, its Query details and "What it shows" are unchanged.

### 5. Consistency

12. `runExtras` takes the effective widget, so the counts of missing values, the data-quality facts and the partial buckets (with their `from` and `until`) describe the filtered rows. `dataBounds` of an empty result stays the whole table's, with no filter of any kind. A KPI's comparison is computed from the rows of the same run, so it follows the filter.
13. The `Filter` widget's own run (its options) never takes dashboard filters, so the options do not shrink when another filter is chosen.

### 6. What is shown

14. **Query details** shows the widget's own filters as today and, when the run result has `applied`, one row "Dashboard filter" with the `text` of each applied filter. It does not list skipped filters.
15. **Copy for AI.** `POST /api/v1/dashboards/:id/widgets/:widgetId/copy` accepts the same optional `filters`, validates and applies them the same way, and adds the line "Dashboard filter (chosen by the person viewing the dashboard, not part of the widget): Plan is Pro" under "What it shows", and the SQL with the condition. The text is the person's own choice, like the widget's own filter values already in the SQL; a hidden column is never filtered, so never shown. The frontend sends the filters only when "Copy for AI" is used on a widget a filter applies to. The model never receives filters: `generate` and `edit` do not take them.

### 7. Frontend

16. `narrow()` and its use in `rowsFor` are removed; results arrive already filtered. A Filter widget's control still lists the values of its own result.
17. **Re-runs.** The chosen values are state of the canvas (as today; not saved). When one changes, the canvas waits 300 ms after the last change, then re-runs every non-Filter widget that the filter targets, passing all current choices, in layout order, at most 4 at a time (`MAX_RUNS`); a run still in flight for such a widget is aborted first (the existing per-widget abort). A widget that a former run reported as skipped for this filter with `column_not_in_table`, `column_hidden` or `type_mismatch` is not re-run for that filter (those reasons depend on the schema and the stored widget, not on the value); `not_a_target` widgets are never re-run.
18. **The mark.** A widget whose last result lists a skipped filter, with a chosen value, for any reason, is marked "not affected by <label>"; the designer is drawing the mark, so the first implementation uses the existing `DataNote` line ("Plan does not apply to this widget") in its place. "Applies to N of M widgets" under the control is the number of targets whose last result has the filter in `applied`, over the number of targets; before a value is chosen the line is not shown.
19. A run that fails (`429`, a timeout) leaves the choice in place; the widget shows its error and its Retry runs again with the current choices.

### 8. Load

20. Each filter change is one run per affected widget (N widgets, N requests, N `source_queries` units, N audit rows). Nothing new is counted: a run with filters is a run. The debounce makes a burst of changes one batch; a run aborted by the client still counts (its unit is taken before it starts), and the audit row says what happened as today.
21. **Rate limit.** One batch of 24 widgets is 24 of the 600 requests per minute per actor; a second batch inside the minute may meet `429 rate_limited`. The affected widgets then show their error with the rate-limit sentence and a Retry, while the others keep their data; nothing retries by itself. A source with `SOURCE_QUERY_BUDGET` set answers `429 budget_exceeded` with `retry-after`; the widget shows the budget sentence the same way. The person is never shown a partly filtered dashboard without a mark: a widget that failed to re-run shows its error state, not stale rows under the new filter.
22. Audit rows: one per run, as today. The row's `sql` and `params` are those of the effective query, so the chosen filter values (data the person typed or picked) are in the audit log like the values of the widget's own filters.

### 9. Safety

23. Read-only by construction: the condition is a bound parameter of a compiled SELECT; no value is put into SQL text. The server never takes a column, table, operator or SQL from the client. Hidden columns cannot be filtered on. The check of value length and count bounds the request.

## Effort estimate

| Part | Work | Estimate |
| --- | --- | --- |
| This spec PR | spec, review | 0.5 day |
| Backend PR | `dashboard-filters.ts` (validation, conversion, applicability, bound filters, texts), shared hidden-column helper in `@paneloom/data`, run and copy routes, `runExtras` on the effective widget, `openapi.ts`, `docs/api.md`, unit tests, integration tests on the CRM and helpdesk fixtures (select, multiselect, date range on date and timestamp, KPI without the column in its result, hidden column, not a target, wrong type, extras consistency, audit row, SQL unchanged for the stored widget), `test:integration` | 1.5 to 2 days |
| Frontend PR | `api.ts` (`runWidget` with filters), `useRuns` with filters, debounce and abort, remove `narrow()`, "Applies to" from the runs, the interim mark, Query details row, Copy with filters, messages, tests (debounce, abort, re-run set, mark, 429), `docs/ui.md` | 2 days |
| Browser checks and fixes | with the designer's mark | 0.5 to 1 day |
| **Total** | | **about 4.5 to 5.5 working days**, in three PRs after this one |

The main risks are the multiselect blank option (decision 6), the mark (the designer's), and the number of runs a filter change causes on a large dashboard.

## Risks / Trade-offs

- A filter matches by column name: a `plan` column of another table has a different meaning but is filtered too. The mark and Query details ("Dashboard filter: Plan is Pro") make it visible; a stricter rule (same table only) would leave the KPI-on-another-table case unfixed.
- A filter change re-runs every target: up to 24 requests. The debounce, the 4-at-a-time queue, the skip of known non-applicable widgets and the existing limits bound it; a very large dashboard may meet `429` on a second change.
- Dropping the "(No value)" option from a multiselect is a small regression against the browser-side behaviour.
- The audit log holds the chosen filter values, as it holds the widget's own.

## Open questions

- Is the multiselect without a "(No value)" option acceptable for the MVP, or should the compiler get an OR group (a larger change, `query-compiler`)?
- The designer's mark for unaffected widgets (the interim is a `DataNote` line).
- Should "Applies to N of M" show before a value is chosen (it would need an extra request or a schema call)?
