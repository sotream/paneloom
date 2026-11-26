## Why

`group-by-identifier` fixed the prompt for `shop-customer-order-totals`: a table per person or item groups by its id and shows the name. A failed run grouped by `customers.name` alone, so the two customers named "Dana Smith" (ids 21 and 51) became one row of 967.5. That change left a "duplicates signal" out on purpose and queued it (its design, decision 4 and Open Questions 2). The signal it meant was a model-facing data check: tell the model in the schema that a name column repeats. It was rejected because the rule must hold whatever the data holds, the signal reaches fewer prompts, every name column is `PERSONAL`, and it costs prompt room. It said where a signal could still help: a chart per person, which cannot show the id, and that measurement should show whether such misses happen.

Today nothing measures that. A merge is caught only where a case's `result_values` happens to see the merged row. A bar chart per customer, a top-N table or a case with looser checks passes or fails for other reasons, and the report never says that a grouping merged two people.

The question this change settles is where the signal lives. The design compares the app, the evals and both, and the owner decided on the evals only (2026-11-25, design 1).

## What Changes

- **A merged-names signal in execute mode** (`eval-harness`, ADDED "The merged-names signal"). For each `DataTable` and `BarChart` that a judged run executes, the runner runs the widget's query once more, with no `limit` or `orderBy`, and with the key of the table of each name dimension (a column `name` or `*_name`) added as a dimension. A label (the values of the widget's own dimensions) that comes back on more than one row was two or more records merged into one row. The key is the column that a foreign key of the schema references, otherwise a column named `id`. It is a read-only query on the local seed, compiled by the same adapter, and it sends nothing to a model.
- **The report carries it, counts only** (`eval-harness`, ADDED "Merged names in the report"). A case gets `mergedNames`: how many judged runs had at least one merged label, present only above 0. `toMarkdown` ends with a `## Merged names` section with one line per such case, only when some case has it. No name, value, table or column goes into the report.
- **The signal changes no outcome** (decided by the owner, 2026-11-25). It is not a check and never fails a run: no case passes or fails because of it, and `compare` and the eval gate do not read it. No prompt, case, scripted answer or id changes.
- **Not in this change: a note in the app.** It would need an extra query per run (a merge cannot be seen in the merged rows), a new fact about a `PERSONAL` column, and new text from the designer. The owner decided against it for now (2026-11-25, design "Decided by the owner"); a text proposal for the designer is kept in the design in case it comes back as its own change.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `eval-harness`: the merged-names signal and its place in the report.

## Impact

- `packages/evals/src/runner.ts` (the extra query in execute mode), `packages/evals/src/report.ts` (the field and the markdown section), `packages/evals/test`, `docs/model.md` (the report fields), `CHANGELOG.md`.
- No change to `packages/model`, `packages/backend`, `packages/frontend`, the prompts or the cases. No billed run: the signal is verified with the scripted provider on a local PostgreSQL. The next billed measurement reports it without further work.
