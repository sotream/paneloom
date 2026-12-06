## Why

Issue #867 (the designer's decision), part 3 of 3 (items 20 to 25; the split is in `ask-ai-panel-states`). The scope chip has no type glyph and does not lead to its widget; a scoped message does not say which widget it was for, and a person who wrote it for a widget that is gone shows nothing; a collapsed panel shows a dot only for an answer; the author is a separate help line.

Read on `main` (8f7e12ca): `ScopeChip` is the title and a ×; the panel's collapsed strip has `unread` for an answer only and no dot while the AI works; the viewer line exists ("Message box"); `ChatMessageView.actor` has `you` and `label` (the label of a token is its name). Items 21 and 22 name one backend change (21).

## What Changes

1. `ScopeChip`: type glyph 16, title, ×; a click on the glyph or title scrolls to the widget; hover border `text-muted`; the placeholder is as now. `ChatPanel` gets `showScope`.
2. A scoped message shows its widget in the bubble (glyph 12 and title, `caption`, `text-subtle`). Backend: the route returns `widget` `{ title, type }` with a person's message that has `widgetId`.
3. The three scope rules of today are written down: a chip leaves with no message when its widget goes; a sent request keeps its widget; an add-widget request with a selection gets the text answer.
4. Collapsed panel: three working dots (on a small plate) on the Ask AI button while the AI works, one still unread dot for an answer or an error.
5. View only: the line stays; rows scroll and peek, "Version N" opens History; no Undo, Apply, options or Retry.
6. Author and widget share one caption line: "Olena · ▤ Revenue by country"; no name on your own messages; a token's name for a message sent with a token.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `chat-panel`: "Selected-widget scope", "Collapse", "The panel as drawn" (MODIFIED, every scenario name kept); "A person's message carries its widget", "Where the widget is read from", "A scoped message shows its widget", "Author and widget share one caption line", "View only" (ADDED).

## Impact

Design system (`Chat.tsx` `ScopeChip` and `ChatPanel`, `chat.css`, stories), frontend (`chat/panel.tsx`, `chat/model.ts`, the scope state of the page, the sheet button's dot), backend (`chat.ts`: a nullable `base_version` column on the messages table, `widget` derived on read). No prompt text change, no model call.
