## Why

On a KPI card 160 px high, two notes about unusual rows are cut with no sign that there is more, and the other notes share one cut line with the change. The designer decided in [#1280](https://github.com/sotream/paneloom/issues/1280) (1 Jan 2027) where the notes go and how to read all of them.

## What Changes

- All notes of a KPI, low confidence included, move from the change row to one place under it: the most important note, up to two lines (one with a `ThresholdMeter`).
- A text button at the end of the change row, "+1 note", "+2 notes" or "Full note", opens a popover with every note, one per line. It replaces the tooltip of the old line.
- A fixed order of a KPI's notes, with the rows left out first.
- Low confidence on a KPI says its reason, not only the two words.
- The card stays 160 px high: at 2 rows its body takes the paddings of the frame, because two lines do not fit today's.
- The sparkline is not drawn with less than 48 px left.

No migration, no API change, no model prompt change, so no billed eval. Charts and tables keep their notes.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `kpi-card`: the place of the notes, the button, the popover, the low-confidence reason.
- `data-notes`: the order of a KPI's notes, no limit of two on a KPI, the KPI part of the unusual and left-out notes.
- `canvas`: the scenarios of a KPI with notes.

## Impact

- `packages/design-system/src`: `KpiCard.tsx`, `ThresholdMeter.tsx`, `WidgetShell.tsx`, `styles/{kpi-card,finding,widget-shell}.css`, stories.
- `packages/frontend/src/canvas`: `data-notes.ts`, `widgets.tsx`, `index.tsx`.
- Tests and the layout check that assert the one line: `packages/storybook/layout/run.ts`, `tester-widget-content-fit-ui`, `kpi-card.test.tsx`, `kpi-unusual-note.test.tsx`, `canvas.test.tsx`.
