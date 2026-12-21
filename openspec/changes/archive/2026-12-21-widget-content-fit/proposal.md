## Why

Widget content does not always fit the row height the layout gives it (designer, #1189). A KPI with a low-confidence footer and notes grows past its row and overlaps the widget below, because `.widget > .pl-shell { flex: 1; height: auto }` in `packages/frontend/src/canvas/canvas.css` lets the shell take its content's height. In a table the second note is cut at the bottom by `overflow: clip` on `.pl-shell__body`. `canvas` "Grid placement" already says a widget SHALL NOT grow with its content, so the rule exists for the box but not for what is inside it: nothing says which part of a widget gives way when the notes do not fit. This change says it.

The designer decided that nothing is clipped, nothing leaves its row, and row height stays independent of data (the 7 Dec decision, so the dashboard does not jump on every filter).

## What Changes

New requirements, one per widget type, plus two rewrites that the new KPI line needs:

- `canvas` (`ADDED`): "Widget content fits its row". The rule for every widget at every size, whatever its data: nothing clipped, nothing outside the widget's box, notes always whole. The row height is the formula of "Grid placement" and is the same with 0, 1, 2 or 3 notes and with or without the low-confidence state.
- `line-chart` (`ADDED`): the plot area takes the height left after the notes; at least 96 px, below that the notes collapse into one line.
- `bar-chart` (`ADDED`): the rows that fit are counted after the notes block (the geometry of #1106, not redefined here); the same collapse.
- `data-table` (`ADDED`): the scroll area takes the height left after the notes; the notes stay outside the scroll; at least 64 px (the sticky header and one row), below that the same collapse.
- `kpi-card` (`MODIFIED`, whole "KpiCard"): the badge and the notes are one line in the change row, with the full text in a tooltip; the footer hint of `low_confidence` is not drawn on a KPI.
- `data-notes` (`MODIFIED`, whole "Notes for repeated ids…"): a KPI shows every note in its one line, not only the first.

Code (frontend and design system only): the shell of a widget takes the line's height instead of its content's; the body stops clipping notes by giving the plot or the table the remaining height; `KpiCard` takes `notes` and `lowConfidence`; Storybook gets the layout check for the three cases.

The geometry of stacked notes (the first note 28 px, each next 20 px) belongs to the parallel change for #1106 and is used here as it stands.

## Capabilities

### Modified Capabilities

- `kpi-card`: "KpiCard" (whole).
- `data-notes`: "Notes for repeated ids and non-positive values, at most two with the missing-values note" (whole).
- `frontend-components`: "Table sort and rows that fit" and "The note of a table": a canvas table scrolls every row, with no "Show all" (corrections of 21 Dec 2026).

### New Requirements

- `canvas`: "Widget content fits its row".
- `line-chart`: "The plot gives room to the notes".
- `bar-chart`: "Bars count after the notes".
- `data-table`: "The table body scrolls, the notes stay".
- `kpi-card`: "A KPI's low-confidence badge and notes are one line", "The KPI line has a tooltip".
- `line-chart`: "The notes collapse into one line" (the one collapse rule, used by the bar chart and the table too).

Refs #1189. Depends on the stacked-note geometry of #1106 (parallel change); if that change is not merged first, this one reads the same numbers (28 px, then 20 px each).
