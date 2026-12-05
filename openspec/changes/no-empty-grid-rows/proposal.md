## Why

Issue #836 (designer decision, point 2 of #820): apply the empty-row rule whenever a version is saved from a model answer, not only on a removal. Nobody can leave a gap on purpose (no drag; the model sets every row), so an empty row in a stored layout is always a layout bug. `grid-closes-after-removal` closed rows on a removal (chat Apply); a generation, a chat change and a widget edit still store whatever rows the model gave.

## What Changes

- Every version saved from a model answer has every empty row closed with `closeEmptyRows` (`@paneloom/catalog/close-empty-rows`, already in the repo): the first dashboard from a request (`POST /api/v1/generate`), a chat turn with outcome `changes` (`POST /api/v1/dashboards/:id/chat`) and a model edit of one widget (`POST /api/v1/dashboards/:id/widgets/:widgetId/edit`). The rule runs on the server, before the version is stored; the `dashboard` in the response is the stored (closed) document.
- The whole document is closed, including gaps in widgets the answer did not touch.
- The chat Apply removal keeps closing in the frontend as today (it saves with `PUT`, a person's save, which stores what it receives).
- The canvas draw-time Filter rule is simplified: its "already empty" case goes. The grid draws the widgets other than `Filter` with every empty row closed (one `closeEmptyRows` call), so there is one rule. The stored `layout` is still never changed by drawing.
- No migration: stored versions are not rewritten. A dashboard stored with a gap draws closed (draw-time pass) and is stored closed at its next version saved from a model answer.
- Out of scope: manual `PUT`, revert and Undo (they store or copy what they are given), prompt text, validator.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `chat-panel`: "One conversation builds and edits" drops the sentence that leaves a model-answer save out, and states that a change is stored closed; all scenarios kept, two added.
- `canvas`: "The grid closes the rows a filter leaves" loses the "already empty stays" case; all scenarios kept, "A gap that was already there" changes its outcome.
- `generation-api`: new requirement "A version saved from a model answer has no empty row" for generate, chat and point edit.

## Impact

- `packages/backend`: `src/api/generate.ts` (generate, point edit) and `src/api/chat.ts` apply `closeEmptyRows` to `result.dashboard` once, in a small shared helper; tests.
- `packages/frontend`: `src/canvas/index.tsx` draw-time pass replaced by `closeEmptyRows` over the non-Filter widgets; tests.
- `docs/catalog.md` or the API docs where the stored layout is described, `CHANGELOG.md`.
- No prompt text change, no billed run, no migration, no new endpoint. Read-only toward user data sources.
