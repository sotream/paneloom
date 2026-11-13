## Why

The empty state for a period outside the data (`empty-period-state`) can say how the model read an ambiguous request: "AI read “February” as 2025." Nothing structured says that today: `assumptions` are free sentences. This needs a field the model writes, which changes the model's output contract and the prompt.

## What Changes

- A new optional widget field `periodReading` `{ said, chose }` (1 to 40 characters each), written by the model only when the request names a period that can be read in more than one way; dropped when a person changes the period.
- The generation prompt asks for it in that case only; eval cases check it.
- The empty state's subline adds " AI read “<said>” as <chose>." when the field is present.

## Capabilities

### Modified Capabilities

- `dashboard-description`, `generation-prompt`, `widget-states` (see `empty-period-state`).

## Impact

- `packages/catalog` (schema, validator, description), `packages/model` (prompt), `packages/evals` (cases; the baseline needs a paid run: the owner's call), `packages/frontend`, docs, `CHANGELOG.md`.

## Out of scope

- A reason when a person chose the period.
- Any data value in a model request: the field holds words from the person's own request and the model's reading, never a value from the data.
