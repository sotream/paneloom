## Why

A `Filter` lists the distinct values of one column, up to its `limit` (50 for the models' filters). With `filter-distinct-values` the limit counts values, but a column with more distinct values than the limit still loses the rest and the control does not say so. A person whose value is missing has no way to know why.

## What Changes

- The run result of a `Filter` whose rows reach its `limit` carries `valuesTotal`: the number of distinct non-null values of the column under the Filter's own conditions, from one extra single-row aggregate in the same source call.
- When `valuesTotal` is more than the values listed, the single-choice menu and the several-values popover end with a non-interactive note in `text-subtle`: "First 50 of 312 values". The trigger is unchanged.
- No change to `QuerySpec`, the catalog, the schema, the model, the prompt or the goldens; no paid run.

## Capabilities

### Modified Capabilities

- `widget-run`: the `valuesTotal` fact.
- `filter-controls` (from `filter-components`, `designer-round-5`): the note row.

## Impact

`packages/backend` (`run-extras.ts`, `dashboards.ts`, openapi, tests), `packages/design-system` (`FilterSelect`, `FilterMultiSelect`, styles, stories, tests), `packages/frontend` (`types.ts`, `filter-bar.tsx`, tests), docs, CHANGELOG.

## Out of scope

- Search in the list. Recorded as a possible next step in design.md.
