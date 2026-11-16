## Why

The designer drew the date range filter (`CalendarDay`, `Calendar`, `DateFilterPopover`, the frames "Filter · date" in light and dark): a trigger "Date", a popover with presets on the left, a one-month calendar on the right, the data's bounds under it and a footer with the summary, Cancel and Apply. Today a `date_range` Filter is two native date inputs, and its value is ANDed with the widget's own conditions. She wants the filter to **replace the period the AI chose** in every widget that has a date, which is a change of meaning, not only of look.

## What Changes

- New design-system components `CalendarDay`, `Calendar`, `DateFilterPopover` and a stateful `DateRangeFilter` (trigger + popover) with the presets Per widget, Last 7/30/90 days, This month, Last month, This quarter, Year to date, a custom range of two clicks and Apply, and the keyboard behaviour of a date grid.
- The canvas draws a `date_range` Filter with it in the `FilterBar` (the two date inputs go). "Per widget" is the empty value.
- **Server: a date range replaces the widget's period.** A widget with a period (`periodOf`) gets that period replaced by the range, on its own period column; a widget without one but with the Filter's column is filtered on it, as today; any other widget is skipped ("Not filtered by <label>"). The run result says which period was replaced, so the header, the empty state and Query details show the range that ran.
- A `date_range` Filter's run returns the data's bounds of its column (one `min`/`max` aggregate) for the caption "Data covers 3 Jan – 25 Mar 2026"; its list of distinct dates is no longer fetched.
- No catalog, schema, model or prompt change; no stored dashboard changes.

## Capabilities

### Modified Capabilities

- `dashboard-filters` (from `server-side-dashboard-filters`): the meaning of a `date_range`.
- `widget-run`: a date Filter's run, the replaced period.
- `filter-controls`, `canvas`: the components and the date filter's behaviour.

## Impact

`packages/backend` (`dashboard-filters.ts`, `dashboards.ts`, `run-extras.ts`, tests), `packages/design-system` (components, styles, stories, tests), `packages/frontend` (filter bar, header period, empty state, Query details, tests), docs, CHANGELOG. No paid run.

## Out of scope

- The "vs previous period" toggle in the `FilterBar` (after MVP, as drawn). A time zone setting for a source. A filter by a column that is not a date.
