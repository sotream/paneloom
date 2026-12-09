## Source

Designer issue https://github.com/sotream/paneloom/issues/926 and its Figma comment: VersionRow `restored` property (node 451-8336), Version history state F, light (901-25022) and dark (901-25161).

## Decision / Why / Rejected (the designer's text, verbatim)

### Decision
1. After a restore, the restored row shows the text "Restored" instead of the button: same style and 84 px area as "Current". "Current" stays on the top row only.
2. The list keeps its scroll position. Focus moves to Close, because the pressed button is gone.
3. "Restored" is still there when the dialog is reopened. It becomes the Restore button again after any change to the dashboard, including moving or resizing a widget.
4. Several restores in a row keep one "Restored the version from …" row at the top: the next restore replaces it. Any other new version in between starts a new row.
5. `POST /dashboards/:id/revert` adds no version if the dashboard was just restored from that version and has not changed since. It answers 200 with the current dashboard.

### Why
- The feedback appears where the person clicked, and the same restore can't be repeated.
- People try several versions to find the right one, so they should not lose their place in the list.
- Duplicates use up the 500-version limit and push out real changes.

### Rejected
- Scrolling to the top: loses the person's place while they compare versions.
- "Current" on both rows: two rows claim the same thing.
- A disabled Restore button: doesn't say what happened.
- Confirmation: adds a step and still allows duplicates.

### Please check
The chat's Undo of a turn uses the same `revert` route. It should keep working with 4 and 5.

## Earlier decisions this replaces

- `dialog-notice` "The list dialog": "When it succeeds, the dialog SHALL show the list again with the new version as the current row at the top". Now the new row may replace the restore row that was there, and the restored row shows "Restored".
- `dashboards-api` "Versions and revert": every revert "SHALL create a new version". Now a repeated revert adds none, and a revert over an unchanged restore row replaces it.

## How the spec reads the designer's text

- "Not changed since" is defined on the document, not on version numbers. Issue #922 saves a moved or resized layout into the current version with no new version, so a version-number rule would miss it. The rule: the current version is a `revert`, it restored `toVersion`, and its document still equals the document of that version (deep equality after `readDocument`). A layout moved in place makes them differ, so "Restored" turns back into the button and a new restore is added.
- "Restored" is drawn from the server (`restoredUnchanged` on the newest entry of the versions list), so it survives reopening and a reload, and the client needs no memory of its own.
- Replacing (item 4) is a delete of the current restore row and a write of the new one with the next version number, in one transaction. A new number keeps version-based conflict detection working (`baseVersion` of a save made on the old row is stale, as the designer asks in #922). Replacement happens only while the restore row is unchanged, so no moved layout is thrown away; if it changed, the restore adds a row and the changed one stays.
- Undo of a turn restores `version - 1` while the turn is the current version, an AI version and never a revert, so it never meets the idempotent or replace rule except as a repeated request (one version, both `200`). A restore from History after an Undo replaces the row Undo wrote: both are restore rows of an unchanged dashboard.
- Scroll: the rows in view stay on screen (browser scroll anchoring does this when a row is added above); at the top the list does not move.
- A holder below `edit` sees "Restored" too, as they see "Current" (text, not a control).

## Name left out of the comparison

A restore no longer changes the dashboard's name (issue #943, specced separately). So the check "has the dashboard changed since the restore", in the idempotent revert, the replacement and `restoredUnchanged`, leaves the title out and compares the rest of the document. Otherwise "Restored" would not show when the dashboard's name differs from the restored version's. Designer, on #926: questions 1 to 3 answered "Yes" (the defaults of the spec stand).

## Owner decision (7 Dec 2026)

Replacing the previous restore row is allowed: its version number is deleted. This is settled, not open.

## Risks

- Replacement deletes a version number that a chat message may name. Only AI versions are named by chat messages, and a replaced row is a `revert`, so no message loses its version.
- Two restores at once: the check and the write share the transaction of the revert today, so at most one version is added.
