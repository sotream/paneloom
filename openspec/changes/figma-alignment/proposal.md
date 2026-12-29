## Why

The full comparison of the app with the Figma mockups (29 Dec) found places where the specs and the mockups disagree. The owner approved following the mockups.

## What Changes

- Texts, type styles, spacing and small layout of the items listed in the deltas.
- A CSV replacement counts only the widgets the new file newly breaks.
- The note of `Show rows` says that yes/no values are shown as true/false (no import change).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `value-merge-chat`: A kept group names itself.
- `chat-panel`: Show rows says how yes/no values are shown, The source menu's size and type.
- `page-table-widths`: Sample values are one line.
- `source-screens`: A pattern-hidden reason is in the samples cell, A just-added source card, Replace confirm texts, The replacement result comes first.
- `source-replace`: Only new breakage counts.
- `filter-controls`: The quiet menu is at least 240 px.
- `form-components`: ComboboxMenu rows keep control text, FileDrop while uploading, RadioOption type.
- `dashboard-start-screen`: SourceChoiceCard is a column.
- `alert-components`: List row type, The empty Alerts text.
- `widget-inspector`: The Query tab's read-only note.
- `merged-value-marker`: The popover title weight.
- `app-navigation`: An empty dashboard shows no update time, Space in empty states.
- `widget-shell`: The peek border is quiet.
- `activity-log`: Copy SQL in the details.
- `api-tokens`: Create access token dialog.
- `settings-screen`: The webhooks line while off.

## Impact

- `packages/design-system`, `packages/frontend`, and `packages/backend/src/api/replace.ts`.
- No prompt change, no database migration, no API shape change.
