## Context

Issue #803 (the designer) and the owner's answer on it. Today:

- `packages/model/src/chat.ts`: `ChatChange` is `{ id, action: "added" | "replaced", title }`. In `evaluate`, each widget of the answer is validated (`validateWidget`) and then pushed to `changes` with `titleOf(w.value)`. The validated widget `w.value` carries its `component`.
- The engine (`runEngine` in `flow.ts`) makes at most two attempts. Attempt 1 uses the `chat` prompt. When it is not valid, `repair` builds the `chat-repair` prompt and attempt 2 runs. Every attempt is pushed to `trace.attempts` (`n`, `promptId`, `outcome`). The selection call is not an attempt (`dashboard-generation`). A provider error ends the flow without a repair.
- `packages/backend/src/api/chat.ts`: `detailOf` builds the stored `detail` from the result: `changes` gets `{ changes, restored? }`, `clarify` gets `{ options }`, `propose_remove` gets `{ widgets }`, and `message` gets nothing. `selection` is added when present. `GET` returns the rows through `view`, and `POST` returns the two stored rows through `view` plus `changes` from the result. A failed turn stores nothing.
- `packages/design-system/src/Chat.tsx`: `ChatChangeRow` is `{ id, title, action }`. `ChatSummary` draws the action word and the title.
- `packages/frontend/src/chat/model.ts`: `summaryRows(m)` maps `m.detail.changes` to rows.

## Goals / Non-Goals

**Goals:** the stored answer carries the widget type of each change and whether the repair ran, both survive a reload, and older messages still work.

**Non-Goals:** drawing the icon or the repair line (the chat redesign), any prompt change, a type for the rows of a removal proposal, rewriting stored messages.

## Decisions

1. **The field is `type` and holds the catalog component name.** It is the `component` of the validated widget, so it is one of `componentNames` of `@paneloom/catalog`: `KpiCard`, `LineChart`, `BarChart`, `DataTable`, `Filter`. The name `type` is the one of the issue. A widget calls the same thing `component`, but `type` is what the designer and the owner agreed on #803. In `ChatChange` of the model it is required, because every change is built from a validated widget. In the API it is optional, because older messages lack it.
2. **A replaced widget has its new type.** When a turn replaces a `BarChart` with a `LineChart` under the same id, the change says `LineChart`. That is the widget the row stands for after the turn.
3. **`repaired` is worked out by the route from the trace.** The answer was repaired when the result is `ok` and `trace.attempts` has two entries, the second with a prompt id that starts with `chat-repair@`. The model's `ChatResult` gets no new field, because the trace already says it. It is one place to compute, next to `selection`, which `detailOf` also takes from the result.
4. **`repaired` covers every stored outcome.** A repair can end in `changes`, `message`, `propose_remove` or a question (`model-prompt`: a repair where a question is allowed may still ask). The flag is stored on any of these. Where the redesign shows the line is the designer's decision. For a `message` outcome, which has no `detail` today, the stored `detail` becomes `{ repaired: true }`.
5. **`repaired` is `true` or absent.** It is never stored as `false`, so an older message and an answer without a repair read the same.
6. **No backfill.** An older message keeps its stored `detail`. The trace was never stored, so its repair cannot be recovered, and a type can only be guessed from the current dashboard, which the frontend does at read time anyway.
7. **The fallback is in the frontend.** For a change with no `type`, the panel uses the `component` of the widget with that id on the dashboard it shows. When there is no such widget, the row has no type and the redesign leaves the 16 px icon slot empty. A stored `type` that is not one of the catalog names is treated as missing. The server does not fill it in on `GET`, because a type taken from today's dashboard is not what the turn changed, and the stored record should not claim it.
8. **The frontend only carries the data now.** No designer screen spec for the redesigned `ChatSummary` exists yet (no open change, pull request or branch for it on 4 Dec). So `ChatChangeRow` gets `type?` and the answer gets `repaired?`, and `ChatSummary` draws as before. The icon and the line come with the chat redesign as a delta of its own.

## Risks / Trade-offs

- [The fallback can show today's type for an older row whose widget was replaced by another component later] → Accepted. It is only for messages stored before this change, and the issue asks for exactly this fallback.
- [`repaired` relies on the attempt count of `runEngine`] → If the engine ever makes more than one repair, the rule becomes "the stored answer did not come from attempt 1". The spec states it as "came from the repair attempt", and the route checks the last attempt's prompt id, not a fixed count.
