## Why

The designer's answers on the line chart: the year on the X axis is noise when repeated, the note for two partial ends should read as a range, the "area" variant is not drawn, several series do not belong in the small size, "Show as table" belongs in the widget header with the other icon buttons, and the Y scale must never cut the data.

## What Changes

- **Year on the X axis** only on the first label and where the year changes ("29 Dec 2025 … 5 Jan 2026"); a range inside one year has no year on the axis. The design-system `LineChart` gets `xYears` (the year of each point) and decides which shown labels carry the year; the frontend passes plain labels.
- **Partial notes.** Both ends partial: "First and last weeks are partial · data 3 Jan – 25 Mar" (an en dash, no "from"/"until"). One-end notes stay. The tooltip note of a partial point stays "Partial week · data from <date>" / "Partial week · data until <date>" (already so).
- **Variant `area`** stays in the catalog schema and is rendered as a plain line (it already is; now a rule with a test).
- **Several series need room.** A `LineChart` with more than one measure in a widget of at most 3 rows is invalid: `layout_too_small` with `minH` 4, so the model's repair retry asks for a taller widget. The renderer keeps the small size defensive for saved dashboards: it draws the first series with "Showing 1 of N series", as today (reachable only for dashboards saved before this change).
- **Show as table** is an icon button in the widget header between Show query and Edit, on a `LineChart` only, `aria-pressed` while the table is shown; it replaces the text button above the chart. The glyph is provisional (the designer draws it later).
- **Y scale.** The top tick is the nearest round number not below the largest value, from 1, 2, 2.5, 5 times a power of ten. `niceScale` already does this for the small size (max 47 gives 50); a test pins it. At the large size the step count is four or five (see design).

## Capabilities

### Modified Capabilities

- `line-chart` (see `line-chart-redesign`, `line-chart-x-label-step`): year on the axis, the Y scale.
- `frontend-components`, `data-notes`: the toggle, the partial note, `area`.
- `layout-rules`: LineChart with several measures needs 4 rows.
- `widget-shell`: the optional table toggle.

## Impact

- `packages/design-system` (`LineChart`, `line-chart.ts`, `WidgetShell`), `packages/catalog` (validator; the prompt's catalog description gains no prop, but the repair text for `layout_too_small` is generic), `packages/frontend` (`messages.ts`, `canvas/line-model.ts`, `canvas/line-chart.tsx`, `canvas/index.tsx`), docs, `CHANGELOG.md`.
- The model's output: a LineChart with several measures at h ≤ 3 now fails validation and is repaired. Evals that use such a case need a check.

## Out of scope

- A Show as table button on `BarChart` (it has "Show all", which already switches to a table).
- The final icon.
