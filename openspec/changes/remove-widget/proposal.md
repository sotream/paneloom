## Why

A widget can only be removed by asking in the chat with no widget selected and typing its name. With the widget selected, "delete" or "hide" is refused (the scoped prompt and the check in `chat.ts`), and the answer does not say what to do instead; there is no way to remove it by hand. The designer's issue #912 (https://github.com/sotream/paneloom/issues/912, Figma `PTD-Components` page Product: inspector Edit 260-1880, the dialog 891-3312) adds a button in the inspector and makes the chat propose the removal when a widget is selected.

## What Changes

- **Inspector, Edit tab:** the last thing, under a line, a ghost `m` button "Remove widget" with `trash-2`, for every widget type. It opens a confirm dialog `Remove “<title>”?` with "You can bring it back from Version history.", Cancel and a primary "Remove widget"; with alerts, the text starts "1 alert on this widget will stop working." / "<n> alerts ...". After it the inspector closes, the selection is cleared and the empty rows close up, as after a removal in the chat.
- **Chat, with a widget selected:** "delete", "remove", "hide" and the like get the usual proposal for the selected widget (its row and "Remove 1 widget"). Adding a widget or changing another one is still refused, and a refusal is replaced by a fixed sentence of the server that says to clear the selection with × first and where to remove (the designer's exact text; "A refusal with a widget selected"). An ordinary change of the widget still goes to the model.
- **Both, selected or not:** a removal proposal shows no sentence that repeats the request, only the rows and the button.
- **No API change, no prompt change.** The manual removal is the existing `PUT /dashboards/:id` with the document without the widget (the function of the chat's Apply); a new version is stored, so Version history and restoring work. The chat's selected-widget removal is decided by the chat route without a model call, so the prompts stay as they are.

## Capabilities

### Modified Capabilities

- `widget-inspector`: "The Edit tab has three sections" (MODIFIED, all scenarios kept); "Remove widget in the Edit tab" (ADDED).
- `chat-panel`: "Selected-widget scope" and "A removal proposal" (MODIFIED, all scenarios kept; scenarios added); "A removal asked for with a widget selected" and "A refusal with a widget selected" (ADDED).

## Impact

`packages/frontend` (`canvas/inspector.tsx`, `chat/panel.tsx`, `chat/model.ts` reused), `packages/backend` (`api/chat.ts`: the removal-intent rule before the model call), design system (a story for the Edit tab, if the inspector has one), docs, `CHANGELOG.md`. `packages/model` prompts and `docs` of prompts unchanged, so no eval run is needed. No migration, no write path to a source.
