## Context (verified in the repository)

- `WidgetShell` has the `empty` state: title fixed to "No rows for this period", optional `emptyDetail` under it, and a footer button "Widen to last 90 days" (`onWiden`). `widgetStates.empty` says "the shell says so and offers a wider period". The canvas does not set the `empty` shell state: for `rowCount` 0 (or no row left after a dashboard filter) it draws `<p>No data for this widget.</p>` in the ready body.
- The run route (`api/dashboards.ts`) compiles the widget's query and executes it once inside `withSource(...)`, with `queryTimeoutMs`, `queryMaxRows` and the request's abort signal; it returns `{ widgetId, columns, rows, rowCount, truncated, durationMs, sql, displaySql, params }`. The query budget is taken once per run.
- `queryDetails` (catalog) already finds a widget's **period**: a two-bound `between` on a bucketed field, or on bounds that read as dates (`parts()`); `periodText` writes it. The compiler accepts `min` and `max` of a `date` or `timestamp` column and `count` with or without a field.
- `KpiCard` has a `note`; charts and the table have `DataNote` (a summary and at most one action).
- The Query tab's Choices (`query-choices`) are `choiceRows(widget)`: assumptions, direction lines, pinned Title and Sort.

## Decisions

### 1. The empty state

1. **When.** The run result has `rowCount` 0. (A dashboard filter that narrows the fetched rows to none keeps today's inline "No data for this widget." because the run was not empty.) The canvas sets the shell state to `empty` for it; no new state is added.
2. **Title: the condition that made it empty.** `emptyTitle(query)` in `@paneloom/catalog`: `No <noun>`, then the period, then the other conditions.
   - `<noun>` is the table name with underscores as spaces (`leads`, `support tickets`). It is the table, not the measure, because "No amount" reads wrongly for a sum.
   - The period is `from <a> to <b>` in the short date wording below; with equal ends `on <date>`. It is the period `queryDetails` finds (the first one when there are several).
   - Other conditions: ` where <condition>` for the first, ` and <condition>` for each next, in the words of `describeQuery` ("stage is won"), at most 2 of them and then ` and more`.
   - Examples: "No leads from 1 to 28 Feb 2025", "No leads", "No leads where stage is won", "No leads from 1 Jan to 28 Feb 2025 where stage is won".
   - The short date wording (English, UTC, no leading zero): same month and year "1 to 28 Feb 2025"; same year "1 Jan to 28 Feb 2025"; otherwise "1 Jan 2025 to 28 Feb 2026".
3. **Subline: the data bounds.** `Data covers <range>` from the run result's `dataBounds` (decision 5). The range is at month granularity: "Jan–Mar 2026" (the same year), "Dec 2025–Mar 2026" (different years), "Jan 2026" (the same month). Without bounds (a table with no rows, an all-null column, the extra query failed) there is no subline.
4. **Action "Change period".** The shell's footer button reads "Change period" (it was "Widen to last 90 days"; that action is dropped). Pressing it opens the inspector on the Query tab, scrolls the Choices list to the **Period** row and focuses that row's "Change" button. A viewer, who has no "Change", gets the Query tab with the row visible and focused on its text. Which row: **a derived Period row**, not the AI's assumption about the period. Reason: an assumption is free text the model wrote, with no marker that says it is about the period, and the period of the query is a fact the code already has (`queryDetails`). The row is "Period: <periodText>" (`from <a> to <b>`), source AI (a period cannot be pinned), shown by the Query tab only (not in Copy for AI, which already has "What it shows"), and its "Change" opens the Edit tab with the AI field prefilled `Change this: "Period: <text>". Instead: `. `choiceRows(widget, { period: true })` adds it after the direction lines; a widget with no period has no row, and then the button is not offered (the title and subline still show).

### 2. The run result's three new fields

5. **`dataBounds`** (only when `rowCount` is 0 and the query has a period): `{ column, min, max }` with `min` and `max` ISO dates or `null`. One aggregate query, built by the server: `min` and `max` of the period's column, with **no filter at all** (the data's own range, so "Data covers" is true of the table, not of what was asked). It is `column` of the `between` the period came from; a column that is not `date` or `timestamp` gets none.
6. **`partialBuckets`** (only for a `LineChart` with a time-bucketed dimension and at least one row): `{ first: boolean, last: boolean }`. One aggregate query with the widget's own filters: `min` and `max` of the bucketed column. Rule, in UTC and at day granularity: for a `week`, `month`, `quarter` or `year` bucket, the first bucket is partial when the minimum date is after the bucket's first day, and the last bucket is partial when the maximum date is before the bucket's last day. For an `hour` or `day` bucket both are `false` (the rule cannot tell, so it says nothing). The first and last bucket are the smallest and largest bucket values of the returned rows. This is a heuristic: a closed month whose last row falls on the 28th reads as partial, so the note says "may be". A truncated result (`truncated` true) gets no flag.
7. **`missing`** (for a widget with `sum` or `avg` of a field): a list `[{ field, missing, total }]`, only entries with `missing > 0`, one per distinct such field in measure order. One aggregate query with the widget's own filters: `count(*)` and `count(<field>)` for each such field; `missing = total - count(field)`. No dimension, so the totals are exact whatever the grouping or the row limit of the main query. A `min`, `max` or `count` measure is not checked.
8. **At most one extra query per run, and it never fails the run.** For an empty result with a period: the bounds query. Otherwise one query that carries what is needed: the bounds of decision 6 (a time series) and the counts of decision 7 (sum or avg), in the same SELECT. It runs inside the same `withSource` call with the run's timeout, row limit and abort signal, is not a separate budget unit (the run took its unit), and is not audited on its own (the run's audit row stays the one run). An error, a timeout or a rejection of the extra query is swallowed and the fields are left out. The main SQL and parameters in the result stay those of the widget's query (the Query tab shows what the widget runs).
9. **Redaction.** The extra queries read only the period or time column and counts, over the same table the widget already reads; a person who can run the widget can read this. Nothing goes to the model.

### 3. The notes

10. **Partial buckets.** Under a time series: "The first and last weeks may be partial" (the bucket word from the bucket: week, month, quarter, year, plural), "The first week may be partial" or "The last month may be partial" when only one is. It is a `DataNote` with no action. There is **no marker on the chart now**; the designer's LineChart design decides it. `partialBuckets` is in the result so the marker can follow without an API change.
11. **Missing values.** "<missing> of <total> <noun> have no <field>" with grouped digits and the noun of decision 2 ("1,100 of 1,500 leads have no amount"; the field with underscores as spaces), only when `missing` > 0. On a `KpiCard` it is the `note`; on a `LineChart`, a `BarChart` and a `DataTable` it is a `DataNote`, shown with the other notes of the widget (more than one is stacked; at most 2 fields are shown, the rest are left out). The note makes no claim about why the values are missing.
12. **Texts** are constants in `messages.ts`.

### 4. Design system

13. `WidgetShell` gets `emptyTitle?` (default "No rows for this period") and `emptyAction?: { label; onClick }` replacing the fixed button; `onWiden` stays for compatibility and, when `emptyAction` is absent, keeps today's "Widen to last 90 days". Stories and tests cover the title, the subline and the action.

## Risks / Trade-offs

- The "may be partial" heuristic can flag a closed bucket; it never hides a partial one.
- Up to one more query per run of a time series or a sum/avg widget; the extra query is a single-row aggregate, but a very large table makes it as slow as the widget. It shares the run's timeout.
- A Period row duplicates the model's own assumption about the period when there is one; deliberate (decision 4).
- The noun is the table name; a table named `t_2024_events` reads badly. A better noun waits for a human label of a table (none exists).

## Open questions

- For the designer: should the KPI card's sparkline also say its last bucket is partial? Default: no.
- For the designer: "Period" as the label of the derived row, and "may be partial".
- For the owner: whether the extra queries should count against the per-source query budget (default: no, they belong to the run).
