## Why

The chat answer is being redesigned (designer's decisions of 3 Dec, issue #803). Each change row of the answer's summary gets an icon for its widget type, and an answer that went through the one `chat-repair` attempt gets a quiet line. The stored message has the data for neither. A change in `detail.changes` is `{ id, action, title }` and has no widget type. Whether the repair ran is known only from `trace.attempts`, and the trace is not stored with the message. The frontend can read a type from the current dashboard, but a widget that was undone or removed later is not there any more, so its row would lose its icon after a reload.

The owner answered on #803 that both are cheap. The change list is built from the validated widget, so its component is at hand. The repair is known when the answer is stored.

## What Changes

- `ChatChange` of `@paneloom/model` gains `type`: the catalog component name of the widget as validated (`KpiCard`, `LineChart`, `BarChart`, `DataTable` or `Filter`).
- The chat route stores `type` with each change in the assistant message's `detail` and returns it in `GET` and `POST /api/v1/dashboards/{id}/chat`.
- The chat route stores `repaired: true` in the assistant message's `detail` when the stored answer came from the repair attempt, for every stored outcome. Otherwise `repaired` is absent and never `false`.
- Both fields are optional in the API. Messages stored before this change keep their `detail` as it is. There is no migration and no backfill.
- Frontend: `ChatChangeRow` of the design system gains `type?`, and the panel passes the message's `repaired?` to where the answer is drawn. For a change with no stored `type`, the panel takes the type from the current dashboard when the widget is still there. Otherwise the type stays empty. With no `repaired`, nothing is passed.
- Nothing new is drawn in this change. The icon and the repair line come with the chat redesign, whose screen spec does not exist yet. Today's rows look the same as before.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `chat-panel`: three added requirements: "A change carries its widget type", "An answer fixed by the repair is marked" and "The panel reads the widget type and the repair". No existing requirement or scenario is changed.

## Impact

- `packages/model`: `src/chat.ts` (`ChatChange.type`, set where the change is pushed), its tests.
- `packages/backend`: `src/api/chat.ts` (`detailOf`: `repaired` from the trace), its tests.
- `packages/design-system`: `src/Chat.tsx` (`ChatChangeRow.type?`), no visual change.
- `packages/frontend`: `src/types.ts` (`detail.changes[].type?`, `detail.repaired?`), `src/chat/model.ts` (`summaryRows` with the dashboard fallback), `src/chat/panel.tsx` (passes the dashboard and `repaired`), their tests.
- `packages/evals`: none needed. `runner.ts` copies `changes` as they are, and the checks read only `id` and `action`.
- `docs/api.md` (the chat rows), `CHANGELOG.md`.
- No prompt text change, no prompt version change, no billed run. The model's history is built from the messages' text only, so it does not see `type` or `repaired`.
- No database migration: `detail` is a JSON column. Read-only toward user data sources: nothing here reads or writes a source.
