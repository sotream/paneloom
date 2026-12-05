## Findings (paths that remove widgets)

- Chat Apply (`chat/panel.tsx` `apply`, `withoutWidgets` in `chat/model.ts`, then `saveDashboard`): the only path that removes widgets from the UI. It keeps every `layout`. This is the bug of #820.
- A change from the model (`outcome: changes`): replaces or adds widgets; the model supplies the `layout` values. Not a removal, unchanged.
- Inspector edits (`canvas/settings.tsx`) and widget Undo (`canvas/history.tsx`): replace one widget, never remove one.
- Chat Undo and the header revert (`dashboard-header.tsx`, `POST .../revert`): copy an older version whole, layouts as they were, so they need no rule.
- `PUT /dashboards/:id`: stores the document it receives; the validator checks bounds and overlap, not gaps. No compaction exists in backend or catalog.
- There is no inspector "Delete" or widget menu delete today. If one is added, it MUST call the same function.
- Layout is stored per widget (`layout {col,row,w,h}`) in each version's document. The canvas draws it as is, except the Filter pass (closed at draw time, stored unchanged).

## Decisions

- Close at store time, not draw time: a draw-only pass would leave export, share and thumbnails with the hole (they read the stored layout).
- Designer decision, [issue #820](https://github.com/sotream/paneloom/issues/820):
  - **Decision:** close old gaps too. A stored layout never keeps an empty row. (1) On a removal, after Apply, every empty row closes, including rows that were already empty before. Widgets below move up, order and columns are kept, and the new layout is stored in that version, so Undo brings back the old one. (2) Wider than this bug, so a separate issue: apply the same rule whenever a version is saved from a model answer, not only on a removal. Then no stored layout has an empty row. Point 2 is out of scope here.
  - **Why:** nobody can leave a gap on purpose. People do not place widgets by hand, there is no drag; the model sets every row. So an empty row in a stored layout is always a layout bug, whether the model made it or an older removal left it, and to the person it looks the same. Keeping it "in case it is deliberate" protects nothing.
  - **Rejected:** closing only the rows that the removal empties (keeps the bug for dashboards that already have gaps); keeping old gaps because the canvas filter rule does (that rule's "already empty" case rests on the same assumption and can be simplified once point 2 is in).
- Widgets beside the removed one keep their place (a space beside a remaining widget stays, as for a Filter beside a KPI). Columns and order never change; only `row` decreases.
- A Filter dropped because all its targets went is simply absent from the widgets after, so its rows close too. A Filter that stays with fewer targets moves nothing.
- Function: `closeEmptyRows(widgets: Widget[]): Widget[]` in `packages/catalog`. Pure, no I/O: `empty` = row indexes below the last used row that no widget covers; each widget gets `row - (number of empty rows above its row)`. Catalog, not frontend, so the backend and any future delete path can use it, and it sits beside `layoutRules`. Unit-test properties: order and columns kept, no overlap created, result passes `validateDashboard`, a layout with no empty row returns equal layouts, old gaps close.
- Undo: restores the previous version unchanged; nothing to compute.
- The canvas Filter pass stays draw-only (it handles Filters still on the dashboard) and keeps its own rule (it must not close old gaps; that stays until the follow-up).

## Alternatives

- Draw-time only for all removals: smaller, but export, share and thumbnails still show the hole. Rejected.
- Close every empty row, old gaps included ("no empty rows" literally): contradicts the canvas rule and its scenario "A gap that was already there", and moves widgets the person did not touch. Kept as the open question below.
- Ask the model to lay out again after a removal: a billed call, needs prompt text, not deterministic. Rejected.
- Backend closes on `PUT`: hides a layout change from the author of the document; whoever sends the PUT owns its layout. Rejected.
