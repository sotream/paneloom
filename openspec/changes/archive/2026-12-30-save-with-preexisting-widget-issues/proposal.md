## Why

A dashboard with two broken widgets (their column is gone or hidden) cannot be saved at all: removing one still leaves the other, so the save is refused. Not even a healthy widget can be removed, and the app does not say why.

## What Changes

- `PUT /api/v1/dashboards/:id` no longer refuses a save because of a widget that was already broken and is not changed by this save.
- A widget that is added or changed, and the rest of the document, are checked as before. `POST` is unchanged.
- A run of a broken widget stays refused, so no hidden column is read.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `dashboards-api`: the check of a save.

## Impact

`packages/backend/src/api/dashboards.ts` (save route) and `access.ts` (`checkDocument`). No migration, no API shape change.
