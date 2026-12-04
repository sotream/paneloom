## Why

Issue #820 (designer): after Apply on a removal proposal (a table and the only Filter) the remaining widgets stay where they were and an empty band is left above the KPI cards. The spec is silent on closing the grid after a removal. The only rule today, `canvas` "The grid closes the rows a filter leaves", closes Filter-only rows at draw time and never stores the result; `withoutWidgets` (chat Apply) drops widgets and keeps every `layout`, so a removal leaves holes.

## What Changes

- A removal that saves a new version (today only chat Apply of a `propose_remove` proposal) closes the rows it empties: a row index that a removed widget covered and that no remaining widget covers is dropped, and every remaining widget below moves up by the number of dropped rows above it. Order and columns stay. The new `layout` values are stored in that version, so canvas, export and share agree.
- Rows that were already empty before the removal stay (the existing canvas rule). This is flagged as a question for the designer: her issue says "no empty rows".
- The last Filter removed: the filter bar disappears and the rows it alone occupied close, in the stored version as well as on screen.
- One pure function, `closeEmptiedRows(before, after)`, in `packages/catalog` (next to `layoutRules`), exported and unit-tested. Chat Apply uses it; the canvas Filter rule MAY reuse it for its draw-time pass.
- Undo restores the previous version unchanged (it copies that version, layouts included).
- Out of scope: new removal UI (no manual widget delete exists today), changes from the model (it supplies layout), prompt text.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `chat-panel`: "One conversation builds and edits" gains the closing rule for an applied removal; all scenarios kept, five added.
- `canvas`: "The grid closes the rows a filter leaves" says the draw-time pass applies to Filters that remain on the dashboard and that a stored removal closes the rows itself; all scenarios kept, one added.

## Impact

- `packages/catalog`: `src/layout-rules.ts` adds `closeEmptiedRows`; export in `index.ts`; unit tests; `docs/catalog.md` mention.
- `packages/frontend`: `src/chat/model.ts` `withoutWidgets` calls it; `src/canvas/index.tsx` MAY use it for the draw-time pass (behaviour unchanged); tests.
- `CHANGELOG.md`.
- No prompt text change, no billed run, no migration (stored versions are not rewritten). Read-only toward user data sources.
