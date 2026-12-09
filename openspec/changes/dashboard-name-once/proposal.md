## Why

A person named a new dashboard "Nina test" on the start screen and sent a request. When the first widget appeared, AI replaced the name with its own. Today the model may write a `title` in any answer that changes widgets (the prompt says "only for a dashboard built from nothing or when asked", but nothing enforces it), and the server stores whatever title the answer carries. Designer issue: sotream/paneloom#943.

## What Changes

- `chat-panel` (`ADDED`): the chat route decides what becomes of the `title` in a model answer. AI names a dashboard once, with its first widget, only while its name is still the placeholder "Untitled dashboard". After that the answer's `title` is applied only when the person asked for a rename in the chat and the answer names the new name. Otherwise it is dropped and the stored name stays. A name given before the first widget stays; a duplicate is not renamed.
- `dashboards-api` (`ADDED`): a restore (`POST /dashboards/:id/revert`) keeps the current name. The chat's Undo sends the new optional `undoTurn: true`; it brings back the earlier name only when the undone turn was a person's chat rename.
- `model-prompt` (`ADDED`, **needs the owner's approval, billed run**): one sentence of the chat prompt changes so the model sets a title only in the two allowed cases and says the new name in its answer. The server rule above works without it; the prompt makes rename-by-asking reliable.

## Capabilities

### Modified Capabilities

- `chat-panel`: new requirements "The dashboard's name is set once by AI" and "The chat's Undo sends undoTurn".
- `dashboards-api`: new requirement "A restore keeps the dashboard's name".
- `model-prompt`: new requirement "The chat prompt says when the title is set".

## Impact

Backend: the chat route (`packages/backend/src/api/chat.ts`), the revert route (`dashboards.ts`), `openapi.ts` (`undoTurn`). Frontend: the Undo of `ChatPanel` passes `undoTurn`. Model: one sentence in the unscoped chat prompt (`packages/model/src/prompt.ts`), gated on approval. No migration, no new column: "not named yet" is the title "Untitled dashboard", the placeholder the draft already stores for an unnamed dashboard.
