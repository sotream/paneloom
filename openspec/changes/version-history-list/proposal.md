## Why

Issue #519: Version history needs a list dialog and a row component. Today it is a `confirm` dialog with `role="dialog"` and no footer, and its body is a plain list: "Version 4: Saved" with a relative time. The designer's Figma file (`W4Mo7g2KGL29K7iuzp0V5u`, page Components, frame "App shell — screens", screens "Dashboard · Version history · Light/Dark · 1620", states A to D) gives it its own shape: versions grouped by day, one row per version with who and when, and a Restore action. A `confirm` dialog has no scroll for a long history, no list semantics and a different width, so the designer decided on a type of its own.

Spec only. The code follows in pull requests by the engineer's agents, one commit per task.

## What Changes

- `Dialog` gets the type `list` (480 px, `role="dialog"`, no footer, a body that scrolls up to 372 px), used by Version history only for now. It replaces the "information only" `confirm` that `dialog-notice` describes today.
- New design-system component `VersionRow` `{ text, meta, current?, onRestore?, restoring?, disabled? }`.
- The Version history body: an optional error `Notice`, then one group per day, newest first.
- Restore with no confirmation step, its restoring state, its failure `Notice`, and the access rule (a holder below `edit` sees no Restore).
- No empty state: a dashboard always has a version.
- Stories for states A to D in light and dark, tests, and the switch of the body of `VersionHistory` in `packages/frontend/src/screens/dashboard-header.tsx` (tasks).

Decisions are in `design.md`, each with its reason and what was rejected.

## Capabilities

### Modified Capabilities

- `dialog-notice`:
  - MODIFIED "Dialog shell" (only the width sentence, the "all six types" wording and the scenario "Widths"; the text is the one of `alerts-review-448`, see Archive order);
  - MODIFIED "The five types" (the table gets a `list` row, "five" becomes "six" in its text and scenarios, the `role="dialog"` override of `confirm` and the information-only clause are removed; the requirement keeps its name, since a rename would need a `RENAMED` entry);
  - MODIFIED "The confirm dialog" (the information-only sentence is removed; the scenario "Information only" stays under its name and now says that such a dialog is a `list`, not a `confirm`; the rest stays);
  - MODIFIED "Stories and checks" (the information-only `confirm` story becomes the `list` stories, states A to D, in light and dark; "five" becomes "six" in the scenario);
  - MODIFIED "Every dialog and notice of the app uses them" (Version history is `list`, no longer `confirm` with `role="dialog"`; the list of nine dialogs stays nine);
  - ADDED "The list dialog" and "Version row".

No new capability.

## Archive order

Archive this change **after `alerts-review-448`**. Its MODIFIED "Dialog shell" is built on the text of `alerts-review-448` (box never scrolls as a whole, `DialogBody`, the line above the footer), not on the one in `openspec/specs/dialog-notice/`; archived before it, this change would put the older text back.

Other open changes that touch `dialog-notice`:

- `alerts-review-448`: MODIFIED "Dialog shell", ADDED "An open menu is in the top layer". Conflict on "Dialog shell": handled by the order above.
- `menu-button-icons`: ADDED only (a menu item's leading icon, in `dialog-notice`). No conflict; no order needed.

I read every open change under `openspec/changes/` that mentions a dialog or Version history. No other one modifies the requirements this change modifies.

## Waits for this change

`review-fixes-3` task 8.1 (switch the body of the dialog of the "Version history" item to `list` and `VersionRow`) waits for this change.

## Dependencies the specs do not cover

Two things the Version history rows show are not served by the API today (details in `design.md`, "What the API gives today"): the actor of a version is not in `GET /dashboards/:id/versions`, and a restore does not record which version it restored. The rows' meta and the "Restored the version from …" text need them. They are tasks 2.1 and 2.2, blocked until the owner decides; this change does not change the API.

## Impact

`packages/design-system` (`Dialog.tsx`, `dialog.css`, new `VersionRow.tsx` and `version-row.css`, `index.ts`, tests), `packages/storybook` (stories), `packages/frontend` (`screens/dashboard-header.tsx`, its tests), `docs/ui.md`, `docs/design-system.md`, `CHANGELOG.md`. Not touched: backend, data sources, tokens, other changes.
