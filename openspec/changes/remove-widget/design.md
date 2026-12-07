## Context

Issue #912 (https://github.com/sotream/paneloom/issues/912) by the designer; Figma `PTD-Components`, page Product (inspector Edit 260-1880; the dialog 891-3312). Today a removal exists only as the chat's `propose_remove` and its Apply (`chat/panel.tsx` `apply`, `withoutWidgets` in `chat/model.ts`, `PUT /dashboards/:id` with `appliesMessageId`). With a widget selected the scoped prompt (`model-prompt`, "answer in words ... the selection must be cleared first") offers the model no `propose_remove`, and `packages/model/src/chat.ts` rejects one in a scoped turn.

## Decisions

### Her decisions (issue #912, "Decision / Why / Rejected")

- **Decision:** the button is at the bottom of Edit. **Why:** removing a widget is rare, as people ask for what they need; and this is where one looks for it. **Rejected:** an action in the widget's header; the Delete key. Source: #912.
- **Decision:** the chat asks with the button, it doesn't remove at once. **Why:** nothing disappears without the person's yes (as decided for removals). **Rejected:** removing at once; refusing. Source: #912.
- **Decision:** "Remove", not "Delete". **Why:** the widget can be brought back; "Delete" is for what is gone for good. **Rejected:** "Delete widget". Source: #912.

### Other items of the issue taken as specified (no Decision block; Rejected: none stated)

- Items 1 to 4 (the button, the dialog and its text, the alert sentence, what happens after), 5 and 6 (the chat with a selection), 7 (no sentence that repeats the request), as the delta specs state them.

### Engineering decisions

- **The manual removal reuses the chat's removal path** (`withoutWidgets`, then `saveDashboard(id, baseVersion, dashboard)`): one version, the Filter rule and the row closing are the same code, and Undo is the one that exists (Version history, restoring the version before). It is not a new endpoint and not a new `change` action (`dashboard-versions` lists `edit`, `pin`, `unpin`, `undo`; the removal stores none, like the chat's). **No API change.** If the implementer finds the save needs one, they stop and say so.
- **The chat with a selection decides in the chat route, not in the model.** The scoped prompt is not changed (a prompt change means a full Haiku and Sonnet run, and a new risk in the one contract all chat answers share), and a scoped turn cannot output `propose_remove` today. So `api/chat.ts` recognises a message that is only a removal request (`delete`, `remove`, `hide`, `drop`, `get rid of`, with `please`, `this`, `it`, `the`, `selected`, `widget` and the widget's own title as the only other words), stores the usual `propose_remove` for the selected widget with its default text and answers without calling the model. The guard in `model/chat.ts` stays: the model still may not propose in a scoped turn. Why: the answer is the proposal the person already knows, and nothing is removed without the button. Rejected: a keyword search anywhere in a long message (it would turn "hide the zero rows" into a removal of the widget).
- **A removal proposal shows no text.** The frontend panel does not draw the answer text of a `propose_remove`; the stored `text` stays for the history (the model's one sentence, or the default). Her item 7 is about the display, so no API or prompt change.
- **The alert count** is read from the alerts of the dashboard that the Alerts tab already loads (`listAlerts(dashboardId)`), filtered by `widgetId`; only a `KpiCard` or a `LineChart` can have alerts. The dialog's text is built from that list when the dialog opens.
- **The dialog is `confirm`** (primary "Remove widget", focus on Cancel as the type's rule says), not `danger`, because she draws it primary.
- **After the save** the dashboard record is replaced by the one the save answers; the selection clears by the rule that the chip goes when the selected widget leaves the dashboard.

## Open questions

- The words that count as a removal request in the chat (English only, a closed list). A longer message about the widget goes to the model and is refused in words. Is a closed list right, or should a model answer decide, which needs a prompt change and a full eval run?
- Item 6: the scoped prompt already tells the model to say the selection must be cleared first, yet she reports the answer does not. If a tester check of scoped refusals shows the model does not say it, the fix is prompt text (not allowed in this change) or a fixed sentence the server adds to a scoped `message` answer. Which does she want, and the exact words?
- A failed read of the dashboard's alerts when the dialog opens: the spec shows the dialog without the alert sentence. Should it say that alerts could not be checked?
- After a manual removal there is no "Undo" button, only Version history (her dialog text says so). Is a toast with Undo wanted?
