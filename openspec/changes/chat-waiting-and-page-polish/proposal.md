## Why

Designer issue [#1271](https://github.com/sotream/paneloom/issues/1271), points 3 to 7: while the AI waits for an answer the canvas still offers ideas and "Source: <name>" looks like the AI is working; a name breaks inside a date; scrollbars are white in the dark theme on a light system; the source page's first table is far wider than its content.

## What Changes

- While the AI's question is unanswered, the empty canvas shows the illustration and one line, no ideas.
- "Source: <name>" goes; only "Change source" with a chevron stays.
- Two-line menu labels break at spaces first.
- `color-scheme` follows the app theme; every scrollbar is thin.
- View data is as wide as its content, at most the page.

No model prompt change, no database migration, no API change.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `dashboard-start-screen`: the waiting canvas.
- `chat-panel`: "Change source" alone.
- `form-components`: where a two-line label breaks.
- `frontend-theme`: `color-scheme` and scrollbars.
- `page-table-widths`, `app-navigation`: View data widths.

## Impact

- `packages/frontend/src`: `screens/Dashboard.tsx`, `screens/start-screen.tsx`, `chat/panel.tsx`, `chat/source-picker.tsx`, `screens/SourceOverview.tsx`, `ui/index.tsx` (`Table`), `messages.ts`, `ui/ui.css`
- `packages/design-system/src`: `Chat.tsx`, `SearchableSelect.tsx`, `MiddleText.tsx`, `page-table.ts`, styles
- Land after `activity-follow-up` (same two requirements).
