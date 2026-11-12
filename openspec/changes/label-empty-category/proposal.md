## Why

A category with no value (a `NULL`, for example "Leads by owner" with 11 leads whose owner is `NULL`) is drawn today as a bar with an empty label: `formatCell(null)` returns `""`, and the label, the tooltip and the accessible name ("`, 11`") are all empty. A reader cannot tell what the bar is, or that it is not a bug. A table cell with no text shows a bare dash, and the filter control lists the text "null".

## What Changes

- One visible label for "no value" in a category, `(empty)`, as the constant `EMPTY_CATEGORY` in `packages/frontend/src/messages.ts`.
- Used in: the `BarChart` category label (and so its tooltip and accessible name), the text cells of a `DataTable` and of the "Show all" table of a bar chart, the x label of a `LineChart` point with no value and the table view of a line chart, and the option label of a `Filter` widget.
- The `LineChart` series name does not apply: series are the measures' aliases, never data values.
- Frontend only. The data stays `NULL`; no query, spec, validator, prompt, copy text or API changes.

## Capabilities

### Modified Capabilities

- `frontend-components`: how the canvas labels a category with no value.

## Impact

- `packages/frontend/src/messages.ts`, `canvas/data-widgets.ts`, `charts/Charts.tsx`, `charts/format.ts`, `canvas/index.tsx` (filter option label), tests in `packages/frontend/test`, `CHANGELOG.md`. No design-system change: the components receive the label as ordinary text.

## Out of scope

- A missing value in a number, percent, currency, date or delta column (they keep their dash or empty delta).
- Query details and Copy for AI (they describe the query, not rows).
- Choosing what to do with the group (hiding it, sorting it last): it stays where the data puts it.
