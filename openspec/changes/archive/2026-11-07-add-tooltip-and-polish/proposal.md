## Why

The designer answered the review questions on the first components (2026-11-07). Five answers change code that is already merged, and one adds a component:

- Inside a widget there are no primary buttons. `primary` is only for the single main action of a popover (Apply). The footer actions of `WidgetShell` are `secondary`; the spec said "the only primary action of its footer", which was wrong.
- `IconButton` needs a Tooltip with the same text as its `aria-label`, and Figma now has it.
- `ThresholdMeter` is 0…100 by default for percent metrics; for other units `max` is required.
- A metric with no good direction is grey with an arrow up or down; the right arrow is only for a change that is practically zero.
- A previous period of 0 gives an absolute change ("+12 vs Sep"), not "No comparison".

## What Changes

- New `Tooltip` and its use by `IconButton` and `ShowQuery` without a label.
- `WidgetShell` footer actions are `secondary` Buttons.
- `ThresholdMeter` gets `unit`; `max` is required when `unit` is not `%`.
- `Delta`: neutral polarity shows up or down; the right arrow only below a flat threshold; a previous of 0 shows the absolute change.
- `KpiCard` grid sizes are recorded: height gives the variant, width is 3 or 4 columns.
- The footer text and the Skeleton shimmer are checked for literal colours (the shimmer already uses tokens only).

## Capabilities

### New Capabilities

- `tooltip`

### Modified Capabilities

- `widget-shell`: footer action variant.
- `kpi-card`: Delta and ThresholdMeter.

## Impact

- `packages/design-system/src`, tests, `docs/design-system.md`, `CHANGELOG.md`.
- No catalog change.

## Out of scope

- Real error codes for the shell (the backend has none for widget queries yet; the example uses a placeholder).
- DataTable, BarChart, LineChart, Filter, fonts.
