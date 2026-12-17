## Context

- A query is one aggregation level: `measures` (`count`, `count_distinct`, `sum`, `avg`, `min`, `max`), `dimensions` (with an optional bucket), `filters`, `orderBy`, `limit`, compiled to one flat `SELECT ... GROUP BY` (`query-compiler`). The SQL check accepts a closed set of forms (a flat select, and the one join form).
- Nothing in it can aggregate twice: `max` of a `sum` has no place to stand. Sum-per-day then last-per-month is a second level of aggregation, so the contract cannot express it today.
- A LineChart already knows a partial last bucket (`runExtras`, `partialBuckets`: first and last bucket cut, from the data's own min and max, week to year buckets). A KpiCard does not ask for it. A KPI without a date range takes its value from the last row of its time-bucketed result and its delta from the row before (`kpiCompare`); with a date range it compares the range with the previous period of the same length (`comparison`).
- `Sparkline` draws a 1.5 px line and an end dot; it has no partial state (`kpi-card`).

## Decisions

### Designer decisions of #1105 (copied, with the issue link)

Source: https://github.com/sotream/paneloom/issues/1105

**Decision**
- A snapshot metric (a level on a date: MRR, paying accounts, active users, balance, stock) is totalled over time in two steps: sum across the other dimensions within each date, then take the value of the last date in the period. Sums of flows (orders, signups, revenue booked) stay as they are.
- The model decides whether a measure is a snapshot (it already noticed "daily snapshots" in an earlier low-confidence note). Its choice shows in Choices as its own line, which the person can change: "MRR is the value on the last day of each month, summed over regions, plans and channels."
- Query details names the step: "Aggregation: Sum per day, last day of each month".
- A KPI never compares a partial period with a full one. When the last period is partial, the card shows the last complete period and its delta to the one before. The partial point on the sparkline is hollow, as on LineChart.
- Labels use the column's human name ("MRR, $" or "Mrr usd" -> "MRR usd"), not the raw one, in Query details and in the missing-values note.

**Why**
- Summing a level over days multiplies it by the number of days. The number looks plausible and is wrong by ~30x, which breaks "every number can be traced and trusted" more than an error would.
- A partial month summed as a full one invents a drop, and the KPI is the first thing people act on.
- The last value is what finance means by "MRR in October". An average of the days would smooth away the month-end figure people report.

**Rejected**
- Average over the days as the default: it isn't the number anyone reports for MRR, and an average of sums still needs the two steps.
- Detecting snapshots from column names alone: "mrr" works, "amount" doesn't tell you anything.
- Leaving it to Choices -> Change: the default must be right; Change is for the exceptions.

**Question to Engineer**
Can the query contract express two steps (sum within a date, then last value per period), or does this need a new aggregation kind (e.g. `last_per_period` over a daily sum)? Your call on the shape; the decisions above are about what the person sees.

### Engineering decisions

### 1. The answer to the Engineer's question: a new aggregation kind, `sum_last`, with one key `dateField`

The contract cannot express two steps; it needs one new kind. The smallest correct shape:

`{ "agg": "sum_last", "field": "mrr_usd", "dateField": "date", "alias": "mrr" }`

Meaning: group the rows by the query's dimensions and by the day of `dateField`; sum `field` in each group; then, for each group of the query's dimensions (each bucket of the time dimension, and each value of another dimension), keep the value of the latest day that has a row. With no dimensions, the latest day of the filtered rows. A row whose `dateField` is empty belongs to no day and is left out. Both steps are in the aggregation, so the person's widget still has one `measures` entry, the same `dimensions`, `filters`, `orderBy` and `limit`; nothing else in the widget schema changes.

Compiled shape (the dialect text stays in the dialects): an inner `SELECT` of the dimensions, the day and the sum, `GROUP BY`; a middle one adding `ROW_NUMBER() OVER (PARTITION BY <dimension aliases> ORDER BY <day alias> DESC)`; an outer `WHERE rn = 1` with the `ORDER BY` and `LIMIT`. The middle level partitions by aliases because the select list and `GROUP BY` of a bucket carry a bound parameter in Postgres (`date_trunc($1::text, ...)`): the same expression written twice would be two different expressions to the database. Window functions exist in Postgres and in MySQL 8 and MariaDB 10.11, the supported versions; the adapters already declare `features.windowFunctions`, and `sum_last` is refused as `unsupported_capability` where it is false. Read-only is unchanged: still one `SELECT`, every identifier quoted, every value a parameter; the SQL check gains this one nested form, as it gained the join form.

Rules the validator and the compiler enforce (the tests check each): `field` a number column and `dateField` a date or timestamp column of the same table (or the same joined table, via `table`, as `field`); every measure of a query that has a `sum_last` is a `sum_last` with the same `dateField` (a flow next to a snapshot would be summed over days of other rows, a different question: use two widgets); a time dimension with the bucket `hour` is refused (a day has several of them); the result column is a `number`.

Alternatives considered:

- **Express it with the existing contract** (a `sum` with a filter on the last date): impossible without knowing the last date of every month before the query runs; one filter per month is not a query.
- **A new top-level `query.steps` or a nested `from` query** (full subqueries): a general second level opens the compiler, the SQL check, the read-only argument, the model's output and every reader of a query to arbitrary SQL shapes for one use. Rejected as far too large.
- **Name it `last_per_period`, a kind over another measure** (the issue's example): the measure would refer to another measure's daily sum, so the widget has two entries for one number and every reader has to pair them. `sum_last` keeps one entry and says what it does.
- **A flag `snapshot: true` on `sum`** (the meaning of `sum` changes by a flag): old readers (Query details, Copy for AI, the missing-values and negative-row notes, exports) would read a `sum` and describe it wrongly; a new kind fails closed in every reader that does not know it.
- **Do the second step in the app** (fetch the daily rows, reduce in code): the rows of a daily table over a year exceed the 10 000 limit and the run budget, and the SQL tab would not be the query that made the number.
- **Per-group last day or one last day for the whole query**: chosen per group (each region's own last day) because the compile stays a plain partition and an empty last day for one region does not hide it. The cost: when one region has no row on the period's last day, a total across regions uses that day's other rows only. Query details says "last day of each month", and the scenario below pins it.

### 2. The model decides; the code checks only what it can

The model sees the column names and the table (as it does for every other choice). One shared rule says what a snapshot is, to use `sum_last` with the date column, to keep `sum` for flows, and to write one assumption of the shape the designer gave, naming the measure in plain words and the dimensions it was summed over. The assumption is a normal one: it shows in Choices with `Change` and the source badge, no new key, no pin. The code cannot know the other dimensions' names from the query alone, so the line is the model's; a check in the evals (`snapshot_choice_line`) tests it. A wrong choice is fixed by the person with Change (the model rewrites the widget), which is the designer's design.

The line is placed in the shared widget rules after the value-rules lines and before the signal rules, as `value-rules-in-prompt` found necessary (A/B: the signal group stays last). The example comes from a domain no eval case uses (a library: books on loan on a given day; books lent per month stay `sum`). Nothing is cut; the size bounds move. The first wording said "never use sum" for a level; in an A/B Sonnet then chose `count_distinct` over `count` in CRM count cases (25 of 30 against 30 of 30 on main). The final wording names the two kinds of number column first and has no prohibition (30 of 30 in the same A/B; 843 characters). In the full run with that wording Haiku used `sum_last` on AdventureWorks `productinventory` by its modification date (2 of 5, wrong numbers). Wording B2 (1 024 characters) adds that a table of current values whose date is when a row last changed has no daily rows and its numbers stay `sum`: Haiku 120 of 120 on the 12 AdventureWorks cases (inventory 10 of 10), Sonnet 28 of 30 on the CRM count cases, in a ten-run screen. The final wording (B3a, 1 032 characters) states the same rule without the sentence on daily rows being one row per day for each mix of the other columns: a date that only says when a record last changed is not a day column, and a table of current values with just that date holds no levels over days.

### 3. Partial period for a KPI

`runExtras` computes `partialBuckets` for a LineChart today. It computes it for a KpiCard with a time bucket of week to year as well (the same single-row query; no new query). The canvas then drops a partial last row before it takes `current` and `previous`, and the sparkline keeps every row. Cases:

- Last bucket partial, at least two complete buckets: the value of the last complete one, its delta to the one before, the comparison text names them ("vs Sep").
- Last bucket partial, one complete bucket: its value, "No comparison".
- Only a partial bucket: its value, "No comparison", and the note "Partial month · data until 16 Nov" in the note line under the value (the LineChart's own words).
- First bucket partial: not used (the KPI reads the end).
- A date range with both ends: unchanged (the range against the previous period of the same length is a like-for-like comparison by construction).

This applies to every time-bucketed KPI, not only to `sum_last`: a partial month of a flow is as wrong a comparison. The sparkline's partial end is a hollow dot (the same 2 px ring style as the LineChart point) with the segment into it dashed, from the same facts.

### 4. Labels

The new Aggregation line is written with the same helper that #1106 item 3 changes for the label; this change adds no label code of its own. Until #1106 lands the line reads with the label that exists then ("Sum of Mrr usd" style), and the scenarios below say "the label of the measure".

## Eval and cost

The rule of `eval-measurement` applies: a run record under `docs/eval-runs/snapshot-measures/` with `--repeat 5`, baseline and result on the same suite, `paneloom-eval compare --min-repeat 5 --require-gain --current`, no case below its baseline, the overall rate not lower. Last full run (`value-rules-in-prompt`, 124 cases): about 5.7 USD for 620 runs per model at 0.10/0.50 (Haiku) and 2/10 (Sonnet) USD per million tokens.

- Result run: all tiers plus 12 new cases (about 136 cases), `--repeat 5`, Haiku 5.5 and Sonnet 5.5: about 680 runs per model; 5.7 USD scaled by 10 % more cases and about 700 more characters per prompt: about 6.3 USD.
- Baseline of the 12 new cases on the old prompt: 60 runs per model, about 0.4 USD (the snapshot cases fail there by design; the flow cases are the regression guard and must stay at their baseline).
- In all about 6.5 USD, ceiling 8 USD with one targeted rerun. Every failure gets a root cause (owner rule); a prompt text change after the first run needs its own full run and budget.

The run is started by the orchestrator after the owner's OK; an implementer never runs it.

## Open questions

Owner decisions:

1. **Prompt change and output schema.** Approve one new rule in all eight tables (wording drafted in `model-prompt`) and the new `sum_last` kind with `dateField` in the model's output. Default: yes.
2. **Budget.** About 6.5 USD, ceiling 8 USD.
3. **Per-group last day.** The default of decision 1 (each group's own last day) against one last day for the whole query. Default: per group.

For the designer:

4. A KPI with a partial last bucket shows the last complete bucket for every measure, flows included (decision 3). Default: yes, it is the rule as she wrote it.
5. The "Partial month" note under a KPI whose only bucket is partial uses the LineChart's words. Default: yes.
