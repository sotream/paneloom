## Why

Chat stops working on large dashboards (https://github.com/sotream/paneloom/issues/1270). Reproduced from the code with a one-table, 21-column source:

- A chat prompt has a budget of 24 500 characters and the system message alone is about 16 000. Only the schema and the repair issues can be cut, so the dashboard and history push the schema out: at 21 widgets the model is sent **no table at all**, at 24 the prompt cannot be built.
- A repair also carries the previous answer (up to 6 000). After "Add 12 more widgets" at 12 widgets it cannot be built (`prompt_too_large`), so all 12 are lost.
- `prompt_too_large` has no text of its own, so the panel shows the invalid-answer text.
- The schema that no longer fits starts table selection on a one-table source ("Looked at 1 of 1 tables").
- `chatTurn` rejects the whole answer when one widget is invalid or the widgets exceed 24.

## What Changes

- A chat prompt with a big dashboard may be up to 39 000 characters, with room kept for the schema; old history and then the previous answer are shortened first. Small dashboards build byte-for-byte as before.
- No chat call is made with a schema that holds no table.
- New widgets that pass validation are kept and the answer says how many are missing. Widgets past the limit of 24 are left out and the answer says so.
- The panel says how many widgets can still be added, gives a too-big request its own text with no Retry, and hides the "Looked at" line for a one-table source.

No system prompt text changes, so no billed eval run. No database migration. API: one additive field, `detail.room`, on a chat message.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `prompt-builder`: the chat budget for a big dashboard.
- `chat-panel`: partial answers, the widget limit, the texts and lines.

## Impact

`packages/model` (`prompt.ts`, `chat.ts`), `packages/backend/src/api/chat.ts`, `packages/frontend` (`messages.ts`, `chat/model.ts`, `chat/panel.tsx`, `types.ts`), `packages/evals/src/runner.ts`, `docs/model.md`, `docs/api.md`.
