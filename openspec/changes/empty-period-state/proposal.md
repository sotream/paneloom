## Why

When the chosen period lies wholly outside the data ("February" read as 2025 on a table that runs from January 2026), the widget says "No leads from 1 to 28 Feb 2025" with a subline: true, but it reads like a result rather than a mistake about the period. The designer's answer: say it plainly, centred, with the bounds of the data and, when the model chose the period, how it read the request.

## What Changes

- An empty result whose period does not overlap the data (the run's `dataBounds`) shows, centred in the widget, the headline "This period is outside the data" and the subline "Data covers 3 Jan – 25 Mar 2026." The "Change period" button stays in the footer. Every other empty result keeps today's state (title from the query, "Data covers Jan–Mar 2026" at month granularity).
- When the model chose the period and said how it read the request, the subline adds the reason: "AI read “February” as 2025." That reason needs a field the model writes: a new optional widget field `periodReading` `{ said, chose }` (see design; **needs the owner's decision**, because it changes the model's output contract and the prompt). Without it the state shows only the bounds.
- `WidgetShell` gets `emptyCentred` to centre the empty message.

## Capabilities

### Modified Capabilities

- `widget-states` (see `empty-results-and-data-notes`): the period outside the data.
- `widget-shell`: `emptyCentred`.
- `dashboard-description`, `generation-prompt`: `periodReading`.

## Impact

- `packages/design-system` (`WidgetShell`), `packages/frontend` (`canvas/index.tsx`, `messages.ts`), `packages/catalog` (the field, validator, description), `packages/model` (prompt), `packages/evals`, docs, `CHANGELOG.md`.
- The prompt changes (a new field), so the eval baseline needs a run (the reason threshold is the owner's call).

## Out of scope

- A reason when a person chose the period (a person's period is not read from words).
- Any data value in a model request: the field holds words from the person's own request and a year or period the model chose, never a value from the data.
