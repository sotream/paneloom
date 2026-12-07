## Context

Issue #922: https://github.com/sotream/paneloom/issues/922 (items 1-18) and its comment of 7 Dec (Version history). The prototype artifact and the Figma frames linked in the issue are the designer's reference; where they differ, the issue text wins, and this spec follows the text.

Today: `packages/frontend/src/canvas/grid.ts` gives 12, 6 or 1 columns by canvas width; the canvas places each widget with `grid-column` / `grid-row` from its stored `{ col, row, w, h }` at 12 columns, spans `ceil(w / 2)` at 6, and draws the Filters in the bar while `closeEmptyRows` closes the rows they leave. Model answers are stored after `closed()` (`packages/backend/src/api/close.ts`). `KpiCard` is `compact` at `h` 2, else `default`. The 8 px corner square of a selected `WidgetShell` is drawn and does nothing. A save is `PUT /dashboards/:id` with `baseVersion`, refused with `409` `version_conflict` when it is not current; `addVersion` in `api/store.ts` writes the next version with `UPDATE dashboards ... WHERE current_version = $base`, and the chat and edit routes store their version the same way with the version read when the turn began.

## Designer decisions (#922, copied as written)

- **Decision:** rows. **Why:** no gaps, whatever the model answers and wherever the person drops a widget. **Rejected:** a free grid, where people tidy the gaps themselves. The cost: no two low widgets stacked next to a tall one.
- **Decision:** minimum widths instead of 6 columns. **Why:** halving odd widths breaks rows. **Rejected:** 6 columns (18 Nov). The height still doesn't depend on the window, except for item 5 (20 Nov).
- **Decision:** KPI cards are 160 px high. **Why:** more of the dashboard is visible without scrolling. **Rejected:** 248.
- **Decision:** the height doesn't follow the data. **Why:** a filter would make the whole dashboard jump. **Rejected:** fitting to content.
- **Decision:** the header moves, the corner resizes. **Why:** the corner means resizing everywhere; the top right has the buttons. **Rejected:** a separate "Edit layout" mode; a handle at the top right.

From the comment of 7 Dec (https://github.com/sotream/paneloom/issues/922):

> How moving and resizing widgets works with Version history:
>
> ### Decision
> 1. Moving or resizing a widget adds no row to Version history. The new layout is saved into the current version.
> 2. Restore brings back the whole version, including its last saved layout.
> 3. Removing a widget still adds a version.
>
> ### Why
> - People rearrange in small steps with pauses, so there is no clear point where one change ends.
> - Old widgets may have no place in a newer layout, so both are restored together.
>
> ### Rejected
> - A row for every move: floods the history.
> - Grouping moves by time: the cutoff would be arbitrary.
> - One layout shared by all versions: breaks when versions have different widgets.
>
> ### Please check
> Saving a layout without a new version still has to detect conflicts when two people edit the same dashboard.

## Earlier decisions this replaces

- **The 6-column grid (18 Nov)**: `widget-inspector` "Grid by canvas width" (≥ 960 gives 12, 600-959 gives 6) and `canvas` "Grid placement" (`ceil(w / 2)`, automatic rows). Both are modified: rows with minimum widths from 600 px, one column below.
- **The height in every column mode (20 Nov, `canvas-row-height`)**: kept as "the height doesn't depend on the window", except item 5 (a KPI card on its own line goes back to 160 px). The old "a widget grows past that height when its content is taller" goes: a row has one height and the height doesn't follow the data.
- **KpiCard grid sizes (`kpi-card`)**: 3 or 4 columns, 2 or 3 rows only. Now any width, 2 to 8 rows, with the new `inline` variant at 2 rows.
- **The validator's sizes from the catalog (`layout-rules` "Sizes per component")**: the rows need a KPI card wider than 4 and higher than 3, and charts of 3 columns; the validator now checks the row bounds.
- **Closing empty rows of model answers (`generation-api`, 5 Dec, `no-empty-grid-rows`)** and **of removals (`chat-panel`, `grid-closes-after-removal`)**: rows close by construction now; the function is the row layout, not `closeEmptyRows`. The canvas rule "The grid closes the rows a filter leaves" stays true (rows follow one another) and is not changed.

## Engineering decisions

**Decision: the stored shape stays `{ col, row, w, h }`, and a row is "widgets that start on the same `row`".** Why: no migration of documents, no dashboard version bump, old dashboards read by item 18 as they are; the first save after this change writes them in rows. Rejected: a new `rows` array in the document (a breaking schema change and a migration).

**Decision: one set of pure functions in `@paneloom/catalog` (`layoutRows`, `toLayout`, `rowLines`, `modelLayout`, `mergeLayout`, `moveWidget`, `resizeWidget`), used by the backend for model answers and by the frontend for drawing, moves, resizes and removals.** Why: the canvas, the thumbnail, the server and Undo then agree by construction; it is how `closeEmptyRows` is shared today.

**Decision: `toLayout` writes the `Filter` widgets into a band of rows at the top.** Why: the Filters are drawn in the filter bar, not in rows, but they still hold cells in the stored layout; at the top they never overlap a row and always meet the pairing rule (a Filter's row is not below its targets).

**Decision: a stored row is kept as it is only in row form (widths add up to 12, one height, within the bounds); any other row gets the default sizes.** Why: item 7 (the model's sizes are not used) and item 18 (saved dashboards by the same rules) together; every dashboard stored before this change was laid out by the model. A row a person sized is always in row form, so it is kept.

**Decision: the conflict check of a layout save is the existing `baseVersion` plus a `layoutRevision` counter on the dashboard row.** The layout route updates `dashboards` with `WHERE id = $1 AND current_version = $2 AND layout_revision = $3` (adding 1) and then the layouts of the version's document, in one transaction; a miss is `409` `version_conflict` with `currentVersion` and `currentLayoutRevision`. Every new version resets the counter to 0 inside `addVersion`. `PUT /dashboards/:id` takes an optional `layoutRevision` (the app always sends it), and the chat and edit routes store their version only while the revision is the one they read, so a layout saved by another editor is never overwritten by an older document. Why: it is the same optimistic check the dashboard already uses, one more column and no lock held across requests. Rejected: `updated_at` as the token (time equality is fragile); a row per layout save in a side table (more to keep and to restore); rebasing a model turn onto a layout saved during it (two layouts to merge, for a rare case: the turn answers `version_changed` as for any other change in between, which the panel already handles).

**Decision: the layout route does not read the source.** It needs `edit` on the dashboard and no `use` on the source and runs only the layout checks of the validator, so arranging works on a dashboard whose source is gone or has changed, and it cannot reach user data.

**Decision: model answers are still validated with their layout as today.** Overlap and bounds of a model answer are still issues and are still repaired. Why: changing what the validator reports on model answers changes the repair loop and the eval results, which this change does not plan. The cost: a size the model cannot express without an overlap (making one of four KPI cards wider) is not applied from the chat (item 10 works where the answer is valid). See "Owner".

**Decision: a `DataTable` may be stored up to 12 rows high.** Why: tables stored before this change (the catalog allowed 12) must still save; by hand a row stops at 8, and a taller one can only be made lower.

**Decision: `catalog[component].size` and `catalog.v2.json` stay.** Why: the catalog description of the prompt prints them; changing them is a prompt text change. The model's sizes are not used any more, so the old sizes in the prompt are harmless.

**Decision: drag and resize use pointer events and CSS, with no new dependency.** Why: the rules are a few pure functions; a drag-and-drop library would add a package for the drop line and the chip only.

**Decision: keyboard moves are saved 500 ms after the last key; pointer moves and resizes on release.** Why: one save per gesture, not one per arrow press.

## Owner

- No prompt text change is needed for items 7-9 (the code computes sizes from the order). Item 10 ("make it wider") works only where the model's answer is valid without an overlap. Making it work for a full row needs either a prompt text change (telling the model that sizes are rows) or validating model answers without the layout checks; both change model behaviour and need a billed eval run and the owner's OK. Not planned here.
- `docs/spec.md` line 29 ("Dashboards live as versioned JSON ... undo/redo ... plain version operations") and line 72 ("minimum sizes per component") stay true, but a layout save now changes the current version in place. Task 7.2 proposes one sentence for the owner to approve.

## Risks

- A dashboard stored before this change looks different the first time it is opened (default sizes, KPI cards at 160 px). This is item 18; the stored layout does not change until someone saves.
- Two editors arranging at the same time: the second gets the conflict sentence and the first layout. Accepted (the designer's "Please check").
