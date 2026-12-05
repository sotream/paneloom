## Findings (paths that store a version)

- Saved from a model answer: `POST /api/v1/generate` (`insertDashboard`, reason `generate`), `POST /api/v1/dashboards/:id/chat` with outcome `changes` (`addVersion`, reason `edit`), `POST /api/v1/dashboards/:id/widgets/:widgetId/edit` (`addVersion`, reason `edit`). Each stores `result.dashboard` as the model and the validator produced it.
- Not from a model answer: `POST /api/v1/dashboards` (a document from the caller), `PUT /api/v1/dashboards/:id` (a person's save: inspector edit, widget Undo, chat Apply of a removal), `POST .../revert` (copies an old version whole). They store what they are given.
- Chat Apply of a removal already closes in the frontend (`withoutWidgets`, `grid-closes-after-removal`); it goes through `PUT`.
- The canvas draw-time Filter pass (`canvas/index.tsx`) closes rows that only a `Filter` covered and keeps rows that were empty before.

## Decisions

- Designer decision, [issue #820](https://github.com/sotream/paneloom/issues/820) (point 2), tracked in [#836](https://github.com/sotream/paneloom/issues/836):
  - **Decision:** apply the same rule whenever a version is saved from a model answer, not only on a removal. Then no stored layout has an empty row. The canvas draw-time rule's "already empty" case can be simplified once this is in.
  - **Why:** nobody can leave a gap on purpose. People do not place widgets by hand, there is no drag; the model sets every row. So an empty row in a stored layout is always a layout bug, whether the model made it or an older removal left it, and to the person it looks the same. Keeping it "in case it is deliberate" protects nothing.
  - **Rejected:** closing only the rows that the removal empties (keeps the bug for dashboards that already have gaps); keeping old gaps because the canvas filter rule does (that rule's "already empty" case rests on the same assumption and can be simplified once point 2 is in).
- Where it runs: the server, on the three model-answer paths, right after the answer is validated and before it is stored. Why: those paths are the only ones the model's layout reaches storage by, so three calls guard every case; the frontend never sees an unclosed model layout, and a client that calls the API directly gets the same result. The `dashboard` in the response is the closed document, so the panel and canvas show what is stored. Rejected: closing in the frontend after the response (a second save, a version with a gap in between, API clients unprotected); closing inside `generateDashboard`/`chatTurn`/`editWidget` (the model package would own a storage rule, and eval reports would stop showing the model's own layout).
- Whole document: the function closes every empty row of the document, also in widgets the answer did not touch. Highlighted changes (`changes`) are by widget id, so moved widgets are not highlighted; a widget that only moved is not "changed".
- Manual `PUT`, revert and Undo are unchanged: whoever sends a `PUT` owns its layout, and Undo must return the earlier version as it was.
- Existing stored dashboards: no migration and no close on read. A stored version is a record (Undo, history, export of a past version must show what was stored); rewriting rows would make versions differ from what people saw, and a read that changes data breaks the read-only reads. They close at the next version saved from a model answer (the rule runs on the whole document). Until then the canvas draw-time pass hides the gap on screen.
- Canvas simplification, exactly: the "already empty" case goes. Before: closed rows = rows only a `Filter` covers; gaps and rows beside remain. After: the grid draws the widgets other than `Filter` with `closeEmptyRows` (every row no drawn widget covers closes). What stays: the Filters are not drawn in the grid (the bar draws them); drawing never changes the stored `layout`; a space beside a remaining widget stays (a Filter beside a KPI); the inspector, validator and pairing rule see the stored layout; scenarios keep their names. What changes: scenario "A gap that was already there" now closes the gap on screen too; the hand-written `covered`/`closed`/`shift` code is replaced by one call. A stored gap in an old dashboard is drawn closed while the stored `row` stays, so an export or share of that old version still has the gap until the next model-answer save.
- Function and its import path are unchanged from `grid-closes-after-removal`: pure, in `packages/catalog`, subpath `@paneloom/catalog/close-empty-rows` for the frontend; the backend may import the catalog index.

## Open questions

- Canvas: the designer said the "already empty" case "can be simplified". This change reads that as removing it (old gaps also close on screen). If she meant only removing the code that special-cases it while still showing old gaps, say so; the stored result is the same either way.

## Alternatives

- Close on read (`GET`) for old dashboards: hides stored data, makes the stored version differ from what an export or API client reads in the same call. Rejected.
- One-off migration of every stored version: rewrites history, long transaction on big stores, no gain over closing at the next save. Rejected.
- Close in the validator: the validator reports problems, it does not change documents. Rejected.
