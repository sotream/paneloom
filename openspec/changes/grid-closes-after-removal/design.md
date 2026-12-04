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
- Same row rule as the canvas Filter rule: a row index is dropped only if a removed widget covered it and no remaining widget does. Rows empty before the removal stay. Consistent with the existing requirement; flagged for the designer, whose issue says "no empty rows".
- Widgets beside the removed one keep their place (a space beside a remaining widget stays, as for a Filter beside a KPI). Columns and order never change; only `row` decreases.
- A Filter dropped because all its targets went counts as removed, so its rows close too. A Filter that stays with fewer targets moves nothing.
- Function: `closeEmptiedRows(before: Widget[], after: Widget[]): Widget[]` in `packages/catalog`. Pure, no I/O: `removed = before minus after` by id; `emptied` = row indexes covered by a removed widget and by no widget of `after`; each widget of `after` gets `row - (number of emptied rows below its row)`. Catalog, not frontend, so the backend and any future delete path can use it, and it sits beside `layoutRules`. Unit-test properties: order and columns kept, no overlap created, result passes `validateDashboard`, nothing removed returns equal layouts.
- Undo: restores the previous version unchanged; nothing to compute.
- The canvas Filter pass stays draw-only (it handles Filters still on the dashboard) and MAY call the same function with the widgets with and without Filters, so one rule exists in code.

## Alternatives

- Draw-time only for all removals: smaller, but export, share and thumbnails still show the hole. Rejected.
- Close every empty row, old gaps included ("no empty rows" literally): contradicts the canvas rule and its scenario "A gap that was already there", and moves widgets the person did not touch. Kept as the open question below.
- Ask the model to lay out again after a removal: a billed call, needs prompt text, not deterministic. Rejected.
- Backend closes on `PUT`: hides a layout change from the author of the document; whoever sends the PUT owns its layout. Rejected.

## Open question for the designer

Rows that were empty before the removal stay. Is that right, or should a removal also close old gaps? (Her issue: "no empty rows".) Recommended: stay, as a person may have left the gap on purpose; if she wants old gaps closed too, the rule changes in one place and one scenario is replaced.
