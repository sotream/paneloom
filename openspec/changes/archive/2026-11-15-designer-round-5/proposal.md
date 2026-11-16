## Why

The designer answered the open questions of `filter-components` (round 5). Four answers change what that change says, so they are written down here as a delta; `filter-components` stays as merged.

## What Changes

- A single choice (`select`) is a Select, not a list of radios in checkbox clothes: the `FilterTrigger` opens a `FilterMenu` of `FilterMenuItem`s (her `Menu` and `MenuItem`). A click chooses and closes; there is no footer and no Apply; the current value has a check mark on the right; the first item "All" clears the filter; a highlighted row is one state for the mouse and the keyboard. ARIA pattern: select-only combobox with a listbox.
- No counts: `FilterOption` has `showCount`, false everywhere. Value order: alphabetical (numeric-aware, case-insensitive), because nothing in our data carries a natural order.
- The "(No <label>)" row stays for a single choice only (confirmed).
- A cancelled re-run under a new filter shows "Query cancelled", never the old rows (confirmed, one scenario added).
- "Applies to N of M widgets" and "Reset" on the right of the `FilterBar` (confirmed, no change).

## Capabilities

### Modified Capabilities

- `filter-controls` (from `filter-components`): the single-choice control and the order of values.
- `canvas`: the order of values; a cancelled filtered re-run.

## Impact

`packages/design-system` (new `FilterMenu`, `FilterMenuItem`; `FilterPopover` is for several values only), `packages/frontend`, docs, CHANGELOG. No catalog, schema, server, model or prompt change; no paid run.

## Out of scope

- The date range control. Row counts. A natural order for values (see design.md).
