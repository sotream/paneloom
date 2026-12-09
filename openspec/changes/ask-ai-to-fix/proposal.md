## Why

A broken widget offers "Edit widget" (#883), but a column cannot be changed in Edit, and the button does what the pencil above it does. With KPI cards at 160 px (#922) the error text and the button no longer fit. The designer's issue #947 (https://github.com/sotream/paneloom/issues/947) replaces the button with "Ask AI to fix" and makes errors fit a small card. It replaces items 13 (the text for a changed column) and 14 of #883 (archived change `replace-file-clarity`).

## What Changes

- "Ask AI to fix" (ghost, size s, `sparkles`) replaces "Edit widget" everywhere (missing column, changed column, query too heavy). It selects the widget, opens Ask AI when collapsed, and puts a request in the field without sending it; text already in the field stays. The inspector does not open.
- The error button of a widget is ghost, size s, with an icon (`sparkles`, or `rotate-cw` for Retry). "Cancel query" and the buttons of empty widgets stay as they are.
- The reason is always visible, up to two lines, then "…" with a tooltip.
- The changed-column reason is shorter: "“amount” is now text, not a number." for every type of source.
- A widget 2 rows high (160 px) does not show the error code. The rule is by rows, so it holds before and after #922 (open spec PR #941, widget-rows).

## Capabilities

### Modified Capabilities

- `canvas`: "A widget says which column is the problem" (MODIFIED); "Ask AI to fix a broken widget" and "A widget two rows high hides its error code" (ADDED).
- `widget-shell`: "States" (MODIFIED, ghost error action); "The reason of an error is always visible" (ADDED).
- `frontend-components`: "A widget too expensive to run" (MODIFIED).
- `source-replace`: "Nothing is fixed for the person" (MODIFIED, the button name).
- `chat-panel`: "A request put in the field from a widget" (ADDED).

## Impact

`packages/frontend` (`canvas/index.tsx`, `canvas/error-codes.ts`, `replace-model.ts` type words, the chat panel's field), `packages/design-system` (`WidgetShell` error action and reason clamp), docs (`docs/ui.md`), `CHANGELOG.md`. No API change, no migration, no write path to a source. No prompt change.
