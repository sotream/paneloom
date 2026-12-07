## Why

Pressing Restore repeatedly on one row of Version history adds an identical version each time. In a scrolled list the new top row is out of view, so it looks like nothing happened. Duplicates also use up the 500-version limit. Designer issue: sotream/paneloom#926.

## What Changes

- `dialog-notice` (`MODIFIED`, "The list dialog" and "Version row", whole): after a restore the restored row shows "Restored" in place of the button (same style and 84 px area as "Current"); the list keeps its scroll position; focus moves to Close; "Restored" persists across reopen until the dashboard changes in any way (including moving or resizing a widget); consecutive restores keep one restore row. `VersionRow` gets `restored`. New scenarios.
- `dashboards-api` (`MODIFIED`, "Versions and revert", whole): `POST /dashboards/:id/revert` adds no version when the dashboard was just restored from that version and has not changed (`200` with the current dashboard); a restore of another version replaces the restore row at the top when the dashboard has not changed.
- `dashboard-versions` (`ADDED`): the versions list returns `restoredUnchanged` on the newest entry, so the client draws "Restored" from the server.
- `chat-panel` and `widget-tools` (`ADDED`): the Undo of a turn and "Undo last change" keep working with the new revert rules.

## Capabilities

### Modified Capabilities

- `dialog-notice`: "The list dialog", "Version row".
- `dashboards-api`: "Versions and revert".
- `dashboard-versions`: new requirement "The versions list says whether the last restore still stands".
- `chat-panel`: new requirement "Undo of a turn keeps working with the restore rules".
- `widget-tools`: new requirement "Undo the last change with the restore rules".

## Impact

Backend: the revert route (`packages/backend/src/api/dashboards.ts`), the versions list, `openapi.ts` (`restoredUnchanged`). Frontend: `VersionHistory` in `dashboard-header.tsx`, `VersionRow` in the design system, stories. No migration, no new column. The rule "changed since" is stated on the document of the current version, so it holds whether or not layout changes add a version (issue #922 saves them into the current version with no new version).
