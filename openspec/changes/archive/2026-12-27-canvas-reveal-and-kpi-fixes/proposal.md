## Why

Designer issue [#1261](https://github.com/sotream/paneloom/issues/1261), found on build d9d2496: a widget added by the chat can land below the screen, so the request seems to do nothing; a second KPI card gets a full-width row of its own; a KPI note cuts the comparison ("+14.6% vs 9 of 3,436 rows ..." reads as a comparison with nine rows).

## What Changes

- After an answer with changes, the canvas scrolls to the topmost added or changed widget, and each wash starts when its widget is in view.
- A new KPI card that joins a row of KPI cards shares it equally; the model's width is ignored for it.
- On a KPI card the change with its comparison is never cut; the note takes the width left and goes to its own line when there is not enough.

No model prompt change, no database migration, no API change.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `canvas`: scroll to what an answer changed.
- `widget-animations`: the wash waits until the widget is in view.
- `layout-rules`: the width of a new KPI card that joins KPI cards.
- `kpi-card`: the change row wraps the note instead of cutting the change.

## Impact

- `packages/frontend/src/canvas/index.tsx`, `canvas/motion.ts`, `screens/Dashboard.tsx`, `ui/ui.css`
- `packages/catalog/src/rows.ts` (`mergeLayout`)
- `packages/design-system/src/styles/kpi-card.css`
