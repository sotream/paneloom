## Why

Issue #867 (the designer's decision, from six chat design sessions, 3 to 6 Dec). She went through every state of the Ask AI panel against `main`. The issue is large (25 items), so it is split into three changes in one pull request, each independently implementable:

1. `ask-ai-panel-states` (this change): items 1 to 10 and the send button: the working line, Stop, the field while the AI works, the new send button, Stopped, failures, Retry, `version_changed`.
2. `ask-ai-panel-answers`: items 11 to 19: an answer with changes, change rows, peek, rhythm, clarify, removal proposal, the version of an applied removal.
3. `ask-ai-panel-scope`: items 20 to 25: the scope chip, the widget shown in a scoped message (backend), collapsed panel dots, view only, authors.

No change depends on another to build or to test. Where one reads text that another changes, this is said in its design. The backend parts of #867 already landed (#803, #814, #819, #820, #830) except the two the issue names (items 19 and 21), which are in change 2 and change 3.

Read on `main` (8f7e12ca): the in-flight answer is `ChatSteps` with the one step "Working on your request"; the send button is `surface-inverse` and `aria-disabled` while a turn runs ("Waiting for the answer"); a failed turn is the text with a `Retry` or `Send again` Button; "Send again" reloads and sends at once; `modelFailure` holds the four provider texts; `sendChat` has no abort path from the panel.

## What Changes

1. While the AI works: one status line (three working dots, "Working on your request" in `label` `text-muted`, a counter from 5 s), a second line for a local model from about 10 s.
2. The send button becomes Stop while a turn runs; the field stays available as one draft; Enter does nothing; Undo of the previous change is disabled ("Wait for the answer").
3. The send button of #548 is replaced: no plate when empty, `surface-action-soft` plate when there is something to send. Two tokens, interim in `pending-tokens.css`.
4. After Stop: "Stopped. Nothing changed." and a Retry icon button. A request that did not reach a result goes back into the field.
5. A failure looks like Stopped (red icon only), Retry only where trying again can help; the other failures say what to do.
6. `version_changed`: the new version loads at once, the request goes back into the field, "Send again" sends the request of the bubble. Retry also for a network failure, a 5xx and `source_unreachable`. Retry and "Send again" never take the field's text.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `chat-panel`: "Message box" and "A stale conversation" (MODIFIED, every scenario name kept, scenarios that named the filled button, "Waiting for the answer" and the Send again that reloads and sends are reworded); "The working line", "The working counter", "The local model line", "The field while the AI works", "The Stop button", "Stop ends the turn", "A request that did not reach a result comes back", "A failure looks like Stopped", "Retry only where trying again can help" (ADDED).
- `icon-catalogue`: "SquareIcon", "Retry and error icons are not redrawn" (ADDED).
- `theme-tokens`: "surface-action-soft is interim", "surface-action-soft lives in the interim file", "A test notices the export" (ADDED).

## Impact

Design system (`Chat.tsx`, `chat.css`, `icons.tsx`, `icon-catalogue.ts`, `icon-motion.css`, `pending-tokens.css`, stories), frontend (`chat/panel.tsx`, `messages.ts`, `api.ts` for the abort signal). No backend change, no prompt text change, no model call, no telemetry. The local-model line reads `provider` from the settings the page already loads.
