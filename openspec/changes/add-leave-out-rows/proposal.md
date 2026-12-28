## Why

Slice 1 (`add-unusual-row-notes`) says that rows are unusual, but the person would have to write the filter. Slice 2 of [#1264](https://github.com/sotream/paneloom/issues/1264): the chat asks, and the person decides. Depends on slice 1.

## What Changes

- A chat card per finding with `Show rows`, `Keep`, `Exclude`.
- A decision stored per source. `Exclude` makes every query of that table skip the rows (a `WHERE` condition; the source is never written), with a dashboard version and Undo. `Keep` stops the question.
- Widgets say "3 tickets dated after today excluded".
- An "Excluded rows" table on the source page with `Include again`, which asks first.

## Capabilities

### New Capabilities
- `row-rules`: the stored decisions, their routes and where they apply.
- `leave-out-chat`: the finding, the card's picks and their answers.

### Modified Capabilities
- `query-compiler`, `chat-panel`, `source-screens`, `data-notes` (added requirements only).

## Impact

Migration `0032_row_rules.sql` (new table, two new chat outcomes). API: new routes and a new run-result field. `data/src/compile.ts`, `types.ts`; `backend/src/api/row-rules.ts`, `row-findings.ts` (new), `value-rules.ts`, `chat.ts`, `dashboards.ts`, `run-extras.ts`, `openapi.ts`; `frontend/src/chat/panel.tsx`, `canvas/data-notes.ts`, `screens/SourceOverview.tsx`; design-system `FindingCard`. No prompt change.
