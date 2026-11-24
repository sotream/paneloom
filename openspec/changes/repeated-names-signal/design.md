## Context

- `group-by-identifier` design, decision 4: the "`duplicates` signal on name columns" was a data check sent to the model, and it was rejected for that change. Open Questions 2 queued the chart case: a `BarChart` per person cannot show the id, so two people with one name share a bar, and only a signal could tell.
- The app already shows data notes under a widget (`data-notes`): partial buckets, missing values, `repeats` of an id-like column and non-positive values, at most two quality notes, from facts that `packages/backend/src/api/run-extras.ts` reads with extra counting queries. `run-extras` leaves the widget's own dimensions out of `repeats`, because repeats are expected there.
- The eval runner in execute mode compiles each widget with the Postgres adapter and runs it on the seed (`packages/evals/src/runner.ts`, `ctx.execute`). The schema of a case carries `relations` (the shop and AdventureWorks seeds have foreign keys).

## Goals / Non-Goals

Goals: know, per case and model, how often a grouping merges records that share a label. Keep it free to verify and out of every pass rate.

Non-goals: a prompt change, a data check for the model, a note in the app, a change to any case outcome.

## Decisions

### 1. Where the signal lives: the evals now, the app only on evidence

A merge cannot be seen in the result that made it. Grouped by `customers.name`, "Dana Smith" is one row; no label repeats. A label repeats only in the correct answer, grouped by id and name, where the id column already tells the two apart. So a check on "repeated values in the label column" of the shown rows would fire on the right answer and never on the wrong one. Any working signal needs a second query that groups by the key as well.

- **(a) The app.** A new run fact in `run-extras`: for a `DataTable` or `BarChart` grouped by a non-key column, count the labels that hold more than one key under the widget's filters, and show a `DataNote`. Cost: one more query per run of such a widget (cheap, but on the user's database, under the run deadline); a new fact about a `PERSONAL` column (a count, shown to the user, never sent to the model; the owner's decision of 2026-11-16 lets code-only profiling ignore `PERSONAL`, but a note per run is new and should be confirmed); new user-facing text that needs the designer; a new place in the two-note limit of `data-notes`.
- **(b) The evals.** The same idea on the seed, in execute mode only, reported as counts. Free, no text, no `PERSONAL` question (the seeds are fixtures).
- **(c) Both.** (b) and then (a).

Recommendation: **(b)**. It is the measurement that `group-by-identifier` said should come first: if the merged-names count is near zero after the new prompt rule, the app note is not worth a query per run and a designer round. If it stays high for charts, (a) follows as its own change with this evidence, the designer's text and the owner's word on `PERSONAL`.

Text proposal for the designer, kept for (a) and not part of this change: "2 customers share a name and are summed in one row" (the noun from the table, as in the missing-values note). The designer approves or rewrites it; the UI part waits for her.

### 2. The extra query

For each `DataTable` and `BarChart` of a judged run in execute mode:

1. Take the dimensions without a `bucket` whose field is `name` or ends in `_name` (`customers.name`, `wh_carriers.carrier_name`). A category such as `stage` or `city` is left out: grouping it by the key would split every group into its records, which is not a merge. For each, find its real table (the base, or the table a join's name stands for) and that table's key: the one column that a schema relation with `to` equal to the table references, otherwise a column named `id`. No key, or two different referenced columns, means that dimension is skipped.
2. Skip the dimension when its field is the key, or when the widget already has the key of the same table reference as a dimension.
3. If any dimension is left, compile the widget's query with each such key added as a dimension of the same table reference (a fresh alias), and with `limit` and `orderBy` removed. Run it with the default limits.
4. Count the labels, the tuples of the widget's own dimension values, that occur on more than one row. Above 0, the run has a merged name.

The query keeps the widget's filters and joins, so it reads what the widget reads. It drops the limit because a merge outside the top N is still a wrong grouping. A compile or execute error of the extra query is ignored (no signal for that widget); it never turns a run into an error. Null keys (the empty group of a `LEFT JOIN`) form one row, so they never count.

### 3. A signal, not a check

The cases already judge the numbers. A check would double-count `shop-customer-order-totals` and change pass rates that the eval gate and `compare` read. As a count beside the outcome it changes nothing that is compared, and the next billed measurement shows it with no new run.

## Risks / Trade-offs

- **Row cap.** The extra query has no limit, so on a large table it may stop at the default row cap and undercount. The seeds are small; a cut count is still a lower bound.
- **The name rule is a heuristic.** A label that is not called `name` or `*_name` (`title`, `label`) is not looked at, and a copied `customer_name` on a fact table would be grouped by the fact table's key and flagged although nothing merged. None of the seeds has such a column; the rule can grow when a case needs it.
- **The key rule is a heuristic.** A table with no foreign key pointing at it and no `id` column gets no signal. That fits the seeds; it can grow if a case needs it.
- **Run time.** One more local query per such widget per run, in execute mode only.

## Open Questions

1. **For the owner: where the signal lives.** (a) a note in the app, (b) the eval signal only, (c) both. Recommendation: (b) now, and (a) as its own change only if the measurement shows merges that the prompt rule does not stop (most likely on charts), with the designer's text and a confirmation that a per-run count over a `PERSONAL` name column is fine.
2. **For the owner: signal or check.** Should a merged name fail a run? Recommendation: no. The cases judge the numbers, and a check would move pass rates that `compare` reads.
