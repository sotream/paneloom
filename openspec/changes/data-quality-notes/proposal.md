## Why

Some data is dirty in a way the model cannot see, because it never sees rows: a ticket number that appears twice (400 rows, 380 distinct), or an average over a duration column where some rows hold 0 or a negative. The widget is valid and runs, and its number is quietly wrong. The person can fix it with one Refine ("count distinct ticket numbers", "ignore rows with a duration of 0 or less") if they are told. The existing "110 of 200 leads have no amount" note does this for missing values; this change adds two more notes of the same kind.

## What Changes

- **Repeated ids:** when a widget counts rows (a `count` measure with no field) on a table with an id-like column, the run compares `count(*)` with `count(distinct <column>)` under the widget's own filters. A note appears only when they differ: "Ticket no repeats: 400 rows, 380 distinct".
- **Non-positive values:** when a widget takes the average of a numeric field, the run counts the rows where the field is 0 or less (for a sum, only negative values). A note: "12 tickets have a resolution minutes of 0 or less" (sum: "... have a negative <field>").
- Both come from the extra aggregate queries `run-extras` already allows (same source call, timeout, limit and cancel signal, no budget unit, no audit row, a failure leaves the note out). At most two extra queries per run.
- At most 2 data-quality notes per widget (the missing-values note included), in the order missing, repeats, non-positive.
- **Shown to people only.** The facts are in the run result for the screen: not in a prompt, not sent to a model, not in Copy for AI. No prompt change, no billed run.

## Capabilities

### Modified Capabilities

- `widget-run` (see `empty-results-and-data-notes`): two more optional fields and the cap of two extra queries.
- `data-notes` (see `empty-results-and-data-notes`): the two notes and the cap.
- `data-package` (see `add-data-layer`): the id-like column rule.

## Impact

- `packages/data` (the id-like rule, exports), `packages/backend/src/api/run-extras.ts`, `dashboards.ts` (the settings' hidden columns), `openapi.ts`, `docs/api.md`, tests (unit and integration on a helpdesk-shaped seed), `packages/frontend` (`canvas/data-notes.ts`, `messages.ts`, `types.ts`, tests), `docs/ui.md`, `CHANGELOG.md`.
- Up to one more single-row aggregate against the source per run of a widget that needs it, with the run's own timeout.

## Out of scope

- Outliers, null-heavy columns other than a measure's field, near-duplicate detection, a fix offered in the note (the person uses Refine).
- Any use of these facts by the model or in Copy for AI.
