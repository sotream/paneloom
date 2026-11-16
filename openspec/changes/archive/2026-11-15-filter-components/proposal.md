## Why

The designer drew the dashboard filter: a trigger field, a popover of checkboxes with Clear and Apply, and a bar that holds the triggers above the dashboard. She wants them to replace the native `select` and the checkbox fieldset of the `Filter` widget. The date range is not drawn yet and keeps its current control.

## What Changes

- New design-system components `FilterTrigger`, `FilterPopover` and `FilterBar` (with a tri-state `Checkbox` row and the row for a single choice), in both themes, with the states of her frames: trigger default, hover, focus, open and disabled, each empty or applied; popover rows default and hover.
- The `Filter` widget with `control: "select"` or `"multiselect"` is drawn with them: the same trigger and popover, one choice for `select`, several for `multiselect`. No catalog, schema, API, server or prompt change.
- The canvas draws the filters of a dashboard in a `FilterBar` above the grid (see design.md for the reading and its cost), with "Applies to N of M widgets" and "Reset".
- The "Not filtered by" mark is the one already built; it is unchanged.
- Tokens `border-control`, `surface-scrim` and the dark `text-subtle` come with the designer's next export; the implementation waits for it.

## Capabilities

### New Capabilities

- `filter-controls`: the three components and their states and keyboard behaviour.

### Modified Capabilities

- `canvas` (see `server-side-dashboard-filters`, `filter-not-applied-note`): how the filters are drawn and chosen.

## Impact

- `packages/design-system` (components, styles, stories, tests), `packages/frontend` (`widgets.tsx` `FilterControl`, canvas layout), `docs/ui.md`, `docs/design-system.md`, `CHANGELOG.md`. No `packages/catalog`, `packages/backend` or `packages/model` change; no paid run.

## Out of scope

- Row counts and the "(No <label>)" row for a `multiselect` (see design.md, Decisions 4 and 5).
- The date range control; a modal scrim (`surface-scrim` is for modal dialogs, a filter popover is not one).
