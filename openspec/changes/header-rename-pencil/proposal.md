## Why

Issue #554: renaming a dashboard takes three steps (the ⋯ menu, Rename, type), and renaming is a common first action on a new dashboard. The Designer asked for a pencil button next to the title.

## What Changes

- **A pencil button in the header.** At the right of the dashboard title, before the ⋯ button: an `IconButton` with the `pencil` icon (it already exists with its hover gesture), named and tooltipped "Rename dashboard", always visible (not hover-only, so it works on touch). It is present only where Rename is: `editor` and `admin`, and, when the dashboard's `level` is known, only for `edit` or `manage`; a viewer or a view-only dashboard has no pencil.
- **The field.** Pressing it turns the title into a text field with all of the text selected. Enter or leaving the field saves, Escape cancels, an empty value restores the previous title. It is the field that Rename in the ⋯ menu already opens in the header (`dashboard-header.tsx`, `RenameField`), so the pencil is a new trigger for the same field and Rename stays as the second route. The spec text did not yet say that Rename opens the title in place; it now does.
- **Leaving the field now saves.** Today leaving the field cancels (the code and the card's Rename: "Escape or leaving the field cancels"). The Designer asked for blur to save, so for the header's field it changes. The Dashboards card's Rename ("The dashboard card's menu") is not touched; see the open questions.
- **Narrow widths.** The title is cut with an ellipsis on one line; the pencil and the ⋯ buttons stay visible.
- **On a draft.** See the open question: the minimal consistent behaviour proposed here is that the pencil is shown on a draft and focuses the draft's title field with its text selected; nothing is saved or sent, the title is stored with the first request as `new-dashboard-draft` says.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `app-navigation`: MODIFIED "Dashboard page header" (the pencil button, the field, Rename as the same field, the rule for who sees them).

## Archive order

"Dashboard page header" is modified by several open changes, each built on the previous one: `app-shell` (the base text), then `alerts-ui-corrections` (the three menu groups, Email report…), then `new-dashboard-draft` (no ⋯ and an editable title on a draft). This change is built on the text of `new-dashboard-draft`, so archive it after `app-shell`, `alerts-ui-corrections` and `new-dashboard-draft`. `per-resource-access-corrections-4` touches only "Dashboards page" (the card), not this requirement.

Overlap noted, not merged: the open PR #553 (`dashboard-card-tilt`) modifies `app-navigation` "Dashboards page" and does not modify "Dashboard page header"; no conflict.

## Impact

- Frontend only: `packages/frontend/src/screens/dashboard-header.tsx` (the pencil button next to the title, the `RenameField`: blur saves, select all, the narrow layout) and the draft title field. `PencilIcon` and its gesture (`pl-gesture--pencil`) exist in the design system; no new icon.
- No API change: the save is the existing `PUT /api/v1/dashboards/:id` on the version just read, as Rename does today.

## Open questions

1. **The pencil on a draft.** `new-dashboard-draft` (merged) says the draft's title is already an editable text field with the placeholder "Untitled dashboard", so there is nothing to turn into a field. The Designer asked that "on a draft the same button edits the draft's title". Proposed minimal behaviour: the pencil is shown on a draft and focuses that field with its text selected (no mode, nothing saved or sent). Alternative: no pencil on a draft, since the field is already open. Designer to choose; this change does not alter the draft's field.
2. **Blur saves only in the header.** The card's Rename on the Dashboards page cancels on blur today. Should it save too, for one behaviour? Not changed here.
3. **Draft with an empty field and the pencil.** On a draft, "an empty value restores the previous title" has no previous title (the field starts empty); an empty draft title stores "Untitled dashboard" with the first request, as `new-dashboard-draft` says. Confirm.
