# Fixes around merged spellings

## Why

Issue #1262 (found on build d9d2496): the merge is right, what surrounds it is not. The merge row in Choices squeezes its text, the Value rules list is very tall, the popover speaks to the wrong person, the chat says one result seven times, a renamed value looks like any merged one, and Remove and Undo change other dashboards with no warning.

## What Changes

- Choices merge row: actions on a second row; editor `Change` and `Undo`, viewer `Show`.
- Value rules list: a table (Name, Spellings, actions) per column; the row shows `Edit name`, and `Remove rule` is in a ⋯ menu.
- Popover: "Merged by you / <name> / manually"; "Full list in Value rules" (a link) only with "and N more".
- Chat: one sentence and one change row after a bulk merge; no per-group lines.
- Renamed values: popover "Renamed from …", Choices "1 renamed"; the rule keeps who renamed it.
- `Remove` and `Undo` in Choices ask first and say in how many dashboards the numbers will change.

Item 7 of the issue (decimals) is the change `bar-label-decimals`.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `widget-inspector`: Choices rows.
- `source-screens`: Value rules list and the confirm dialog.
- `value-rules`: who renamed, `renamed`, `dashboards` in the routes.
- `merged-value-marker`: popover texts.
- `value-merge-chat`: change row and finding lines.
- `chat-panel`: the change row of a pick (requirement added by `keep-finding-open`).

## Impact

- Database: one migration (renamer columns on `value_rules`) with an upgrade fixture.
- API: `value-rules` responses gain `renamed`, `renamedBy`, `dashboards` (additive).
- Model prompt: none.
- Code: `backend/src/api/{value-rules,findings,openapi}.ts`, `backend/migrations`, `frontend/src/{value-rules.ts,types.ts}`, `frontend/src/screens/value-rules-list.tsx`, `frontend/src/canvas/{query-tab,index,data-widgets,widgets,filter-bar}`, `frontend/src/chat/{findings.ts,panel.tsx}`, `design-system/src/{MergedMarker,Chat,icons}.tsx` and styles.
- Order: after `keep-finding-open`. Touches the same files as `rename-refuses-existing-value` and `merge-values-on-rules-page`.
