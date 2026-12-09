## Why

The designer's issue #922 (https://github.com/sotream/paneloom/issues/922, with her comment of 7 Dec on Version history): a dashboard cannot be arranged by hand (the corner square of a selected widget does nothing), the model picks every size and place so gaps appear, and on a canvas of 600 to 959 px (a 1280 px window with the chat open) `span ceil(w / 2)` breaks rows, so four KPI cards become 3 + 1. She decides that widgets sit in rows of one to four, of equal height and filling the width, with minimum widths instead of the 6-column grid, sizes computed by the code instead of the model, and moving and resizing by hand saved into the current version. Spec only; code follows after approval.

## What Changes

- **Rows.** A row has one to four widgets, the same height, filling the width. Default widths are equal shares (a KPI card beside other types takes 3 of 12); default heights are KPI card 2 rows (160 px), charts 4, table 5, never from the data. Minimum widths KPI card 200 px, charts 300, table 320: a row that does not fit is drawn in two or more lines, split as evenly as possible, each line filling the width; a KPI card left on its own line goes back to 160 px. Below 600 px one column, as today. The 6-column grid between 600 and 959 px is gone.
- **Saved dashboards** are read by the same rules: widgets that start on the same grid row are a row, more than four are split, the order stays; a row not stored in row form gets the default sizes. Reading never changes the stored layout.
- **The AI layout.** From the model's layout only the order and the neighbours are used; the code computes the sizes. In a dashboard the AI builds, KPI cards get rows of their own, and a line chart with three or more lines, or more than 90 points where the query tells, is alone in its row. A widget added later goes into the first KPI row with room (KPI card), beside a chart alone in the last row (chart), or a new last row. A size or place asked for in the chat is applied within the rules. This replaces `closeEmptyRows` on model answers.
- **By hand** (editors, mouse or trackpad, canvas from 600 px): move by dragging the header (a `grip-vertical` grip shows on hover), with a `WidgetDragChip`, an empty `surface-sunken` place and a 4 px drop line; resize by the corner square and by the gutters (double click restores the default), in steps of 1/12 and one row, within minimums and a maximum of 8 rows. Keyboard: the grip is a "Move <title>" button with the arrows, and the gutters are separators.
- **Saving.** A move or a resize adds no version: `PUT /api/v1/dashboards/:id/layout` saves the layouts into the current version. Conflicts between two editors are found with the existing `baseVersion` check plus a new `layoutRevision` (a counter on the dashboard, reset by every new version) — `409` `version_conflict` as today. `PUT /dashboards/:id` and the model turns also check it, so a layout saved by another editor is never silently lost. Restore brings back a version with its last saved layout; removing a widget still adds a version.
- **Validator.** Widget sizes are checked against the row bounds (KPI card from 2x2, charts and table from 3x3, up to 12 wide and 8 high; a stored table up to 12 high). `catalog.v2.json` does not change.
- **Model side (owner decision 7 Dec, item 10).** Model answers are validated with `positions: "order"` (no `layout_overlap` / `layout_out_of_bounds`), and the catalog description of the prompt changes: a rows layout line in place of "12 columns ... must not overlap", sizes from the row bounds. So "make it wider" works in a full row and a named place ("next to Revenue") is followed. All eight prompt tables move (generate 123-130, chat 117-124); every system message grows by 330 characters and the bounds move. A billed full eval run (Haiku + Sonnet, about 6 USD) follows, run by the orchestrator.
- **KPI card.** Any width, 2 to 8 rows; at 2 rows a new `inline` variant puts the Sparkline at the right of the value when the card is at least 240 px wide.
- **Design system.** `GripVerticalIcon`, `WidgetDragChip`, the grip and the live resize handle in `WidgetShell`, `KpiCard` `inline`.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `prompt-builder`: "The catalog description" (modified); "Prompt versions of widget-rows", "Size bounds after widget-rows", "Room for the schema after widget-rows" (added).
- `dashboard-validation`: "Model answers are checked without positions" (added).
- `dashboard-generation`: "Per-widget outcomes" (modified).
- `widget-editing`: "Validation of the replacement" (modified).
- `layout-rules`: "Sizes per component" (modified); "Row rules", "Rows of a layout", "Default sizes", "Lines at a narrow width", "A layout from the model", "A widget added or changed later", "Moves and resizes" (added).
- `canvas`: "Grid placement" (modified); "Moving a widget by hand", "Resizing a widget by hand", "Moving and resizing by keyboard", "A layout change is saved into the current version" (added).
- `widget-inspector`: "Grid by canvas width" (modified).
- `chat-panel`: "Inspector overlay" and "One conversation builds and edits" (modified).
- `generation-api`: "A version saved from a model answer has no empty row" (modified).
- `dashboards-api`: "Save a new version" (modified); "Save the layout into the current version" (added).
- `dashboard-versions`: "A layout change adds no version" (added).
- `roles`: "Saving a layout needs editor" (added).
- `kpi-card`: "KpiCard grid sizes" (modified); "The inline variant" (added).
- `widget-shell`: "The move grip, the drag chip and the resize handle" (added).
- `app-navigation`: "The thumbnail draws rows" (added).

## Impact

- `packages/catalog`: `rowRules`, `layoutRows`, `toLayout`, `rowLines`, `modelLayout`, `mergeLayout`, `moveWidget`, `resizeWidget`; the size check and the `positions` option of the validator. `catalog.v2.json` unchanged.
- `packages/model`: `describeCatalog` (layout line, sizes from `rowRules`), the prompt version tables, `positions: "order"` in every model-answer check, hashes and size tests, `docs/model.md`.
- `packages/evals`: one billed full run (Haiku + Sonnet) after the merge, by the orchestrator.
- `packages/backend`: migration `0025_layout_revision.sql`, `addVersion` (resets and checks the revision), `PUT /dashboards/:id` (`layoutRevision`), the new layout route, the permission table, OpenAPI, the dashboard view; `generate.ts`, `chat.ts` and the edit route use `modelLayout` / `mergeLayout` instead of `closed()`.
- `packages/design-system`: `icons.tsx` and the icon catalogue, `WidgetShell`, `WidgetDragChip`, `KpiCard`, stories, `CHANGELOG.md`.
- `packages/frontend`: the canvas rows, `gridColumns`, the KPI variant, drag, resize, keyboard, saving and conflicts, `withoutWidgets`, the thumbnail, messages.
- No data-source access, no write path to user data (the new route writes the internal store only), no new dependency.
- Related, not repeated: the open spec PR #915 (`remove-widget`) uses `withoutWidgets`; with this change that function lays the rows out as "One conversation builds and edits" says.
