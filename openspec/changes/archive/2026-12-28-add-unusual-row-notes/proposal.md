## Why

A few unusual rows change what a person reads (tickets dated after today, averages raised by 99,999, a repeated order that a total adds twice) and the widget says nothing. Source: [#1264](https://github.com/sotream/paneloom/issues/1264). This is slice 1 of 2: code finds the rows and the widget says so. Slice 2 (`add-leave-out-rows`) lets the person leave them out.

## What Changes

- Code (no model) finds rows dated after today, and values made of nines that are far above the rest of the column.
- The run result carries them, and the widget shows a data note that states the fact and never calls the rows errors.
- The "id repeats" note also shows on widgets that add up or count distinct values, not only on widgets that count rows (the second comment of the issue).

## Capabilities

### New Capabilities
- `unusual-rows`: what counts as an unusual row and how a run reports it.

### Modified Capabilities
- `data-notes`: notes for unusual rows; the repeats note on more widgets.
- `widget-run`: the unusual-row counts are outside the limit of two extra aggregates.

## Impact

`packages/backend/src/api/unusual.ts` (new), `run-extras.ts`, `packages/frontend/src/canvas/data-notes.ts`, `messages.ts`, `types.ts`. API: one new optional field of the run result. No migration, no prompt change.
