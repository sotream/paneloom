## Why

Issue #867 (the designer's decision), part 2 of 3 (items 11 to 19; the split is in `ask-ai-panel-states`). The answer to a turn shows steps after it is done, change rows with a border and no type icon, an Undo text button, no assumption, and a removal proposal with an Apply button that stays on old proposals. She redrew the answer: text, change rows, the repair line, one actions line, a calm removal proposal.

Read on `main` (8f7e12ca): `The conversation` still has "steps (a pulsing dot, then a check)"; `ChatSummary` draws bordered rows "Added"/"Replaced"/"Remove"; `panel.tsx` shows `Button` Undo and, under every proposal that is not applied, an Apply `Button`; `ChatChangeRow` already has `type` and the panel already reads `repaired` (#803, #814, #819, #820, #830) but draws neither.

## What Changes

1. An answer with changes: text, change rows, "Fixed an invalid answer before saving." only when `repaired`, the notes "Looked at N of M tables" and the pinned-fields line, then "Version N" and an Undo icon button (latest change only; "Version N · Undone" after Undo). Rows are 24 px high. No steps after the answer.
2. `ChatChangeRow`: no border; type icon 16, title, action word ("added", "changed", "removed"); `FunnelIcon` added.
3. Low confidence: a second line with the assumption (the widget's Hint text).
4. Row hover and focus: `surface-hover`, 6 px wider; peek in any state; click or Enter scrolls to the widget and holds the peek about 1 s, no selection; a Filter row peeks its `FilterTrigger`; a row whose widget is gone is inert.
5. Rhythm: 10 / 6 / 24 px; the person's bubble `surface-sunken`; the AI's answer plain text.
6. Clarify: options stay secondary `s`, placeholder "Or type your answer".
7. Removal proposal: rows with no action word, "Remove N widgets" only under the latest answer, no Dismiss; after it is applied the rows say "removed" and go inert, then "Version N" and Undo.
8. Backend: the version of an applied removal is kept with the proposal message.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `chat-panel`: "The conversation", "One conversation builds and edits" (scenario "A removal"), "The panel reads the widget type and the repair", "A removal proposal carries its widget types" (MODIFIED, every scenario name kept); "A change row", "Change row icons", "A low-confidence row names its assumption", "Row hover and focus", "A row peeks its widget", "A click on a row scrolls to its widget", "A row whose widget is gone is inert", "Notes on how the answer was made", "The actions line", "Undo is an icon button on the latest change", "Clarify", "A removal proposal", "After a removal is applied", "A removal applied before the version was kept" (ADDED).
- `widget-shell`: "Peek" (MODIFIED: any state, held about 1 s after a click).
- `icon-catalogue`: "FunnelIcon", "The type icons of a change row" (ADDED).
- `dashboards-api`: "A removal records the version that applied it", "A bad appliesMessageId is refused" (ADDED).

## Impact

Design system (`Chat.tsx`, `chat.css`, `FilterTrigger.tsx`, `icons.tsx`, `icon-catalogue.ts`, stories), frontend (`chat/panel.tsx`, `chat/model.ts`, the canvas's peek and scroll), backend (`dashboards` PUT, `chat.ts` GET). A migration is not needed: `version` on a message is already a nullable column. No prompt text change, no model call.
