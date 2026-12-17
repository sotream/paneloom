## Why

A measure that is a level on a date (MRR, paying accounts, balance, stock) is summed over the days of a period today. On the Ariel product metrics (one row per day, region, plan and channel) "MRR by month" shows 1 to 3 million while one day is 40 to 105 thousand, because about 30 daily snapshots are added up; the number looks plausible and is about 30 times too high. The KPI then shows -43.9 % for November only because November has 16 days of data. Choices says it honestly, but the default is wrong for this kind of column. Source: designer issue [#1105](https://github.com/sotream/paneloom/issues/1105), which also asks Engineering whether the query contract can express the two steps (sum within a date, then the last value per period) or needs a new aggregation kind. The answer is in `design.md`, decision 1.

## What Changes

- **Query contract** (`dashboard-validation`, `query-compiler`, ADDED): one new aggregation kind `sum_last` with a required `dateField`. It is the sum of `field` across all other columns within each day of `dateField`, then the value of the last day that has data inside each group of the query (each bucket of the time dimension; the whole filtered range when there is none). Flows keep `sum`. No other aggregation, key or dialect text changes. It is gated by the existing capability `features.windowFunctions` (Postgres and MySQL 8 have it), so `capabilities.aggregations` and its equality scenarios do not change.
- **The model decides** (`model-prompt`, ADDED; `prompt-builder`, ADDED): one new rule in the shared widget rules says when a measure is a snapshot, to use `sum_last`, and to write one assumption line in the pattern of the issue ("MRR is the value on the last day of each month, summed over regions, plans and channels."), which shows in Choices as its own line the person can change. No column-name list in code; the model reads the column's name and the table. Prompt ids move, the size bounds move, no existing wording is cut.
- **Query details** (`query-details`, ADDED): Aggregation reads "Sum per day, last day of each month" (the bucket's word; "last day of the period" with no bucket). The label of the measure follows the human name; that label work is [#1106](https://github.com/sotream/paneloom/issues/1106) item 3 and is not specified again here.
- **KPI and sparkline** (`kpi-card`, `widget-run`, ADDED): the run reports the partial last bucket for a KpiCard as it does for a LineChart; a KPI with a time bucket whose last bucket is partial shows the last complete bucket and its delta to the one before, never a partial against a full one; the sparkline's end point for the partial bucket is hollow, as on LineChart.
- **Eval** (`eval-harness`, ADDED): a seed of daily metrics, 12 cases for snapshot against flow, four checks.

## Non-goals

- A second aggregation for averages over days, a `first` or `last` kind for other uses, a per-measure choice of which day. The designer rejected the average as default; a person who wants it uses Change.
- Detecting snapshots by column name in code (rejected in the issue).
- Humanising the missing-values note and the label in Query details beyond the new line: #1106 item 3.
- Changing the stored widgets: a widget saved with `sum` keeps its meaning and its number; only new and regenerated widgets use `sum_last`.

## Impact

`packages/catalog` (measure schema, validator, `describeQuery` and `readableQueryDetails`), `packages/data` (compile for both dialects, the SQL check, display SQL, conformance), `packages/backend` (`runExtras` partial for a KpiCard), `packages/frontend` and `packages/design-system` (KPI complete period, Sparkline hollow end), `packages/model` (prompt text and tables, `PromptId`, hashes), `packages/evals` (seed, cases, checks), `docs/model.md`, `docs/catalog.md`. No migration, no setting, no new screen.

## Billed eval

This changes prompt text and the model's output schema, so it needs the owner's OK and one full eval run (Haiku and Sonnet, about 6.5 USD, ceiling 8 USD) before merge. No eval and no billed call is made by this spec. `tasks.md` group 5 is the gate.
