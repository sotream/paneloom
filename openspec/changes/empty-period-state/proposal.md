## Why

When the chosen period lies wholly outside the data ("February" read as 2025 on a table that runs from January 2026), the widget says "No leads from 1 to 28 Feb 2025" with a subline: true, but it reads like a result rather than a mistake about the period. The designer's answer: say it plainly, centred, with the bounds of the data.

## What Changes

- An empty result whose period does not overlap the data (the run's `dataBounds`) shows, centred in the widget, the headline "This period is outside the data" and the subline "Data covers 3 Jan – 25 Mar 2026." The "Change period" button stays in the footer. Every other empty result keeps today's state (title from the query, "Data covers Jan–Mar 2026" at month granularity).
- `WidgetShell` gets `emptyCentred` to centre the empty message.
- The reason "AI read “February” as 2025." is a separate change, `period-reading`, which waits for the owner's decision: it adds a field to the model's output.

## Capabilities

### Modified Capabilities

- `widget-states` (see `empty-results-and-data-notes`): the period outside the data.
- `widget-shell`: `emptyCentred`.

## Impact

- `packages/design-system` (`WidgetShell`), `packages/frontend` (`canvas/index.tsx`, `messages.ts`), docs, `CHANGELOG.md`. The prompt does not change.

## Out of scope

- The reason for the period (see `period-reading`).
