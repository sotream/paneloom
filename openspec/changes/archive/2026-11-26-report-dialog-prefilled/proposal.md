## Why

Issue #524. `alerts-ui` left the report dialog's "Dashboard prefilled" state waiting for a mockup (`alerts-ui` task 6.9, `alerts-ui-corrections` task 4.2), and "Email report…" of the dashboard menu has opened the plain new-report dialog with the dashboard chosen and still editable. The designer drew the state on 24 November (Figma node 609:23768) and added a `readonly` state to the Select (node 609:23764, set 252:1821).

## What Changes

- **The report dialog** (`alerts-screens`, MODIFIED): opened from the dashboard menu, the Dashboard field is read-only (a report belongs to one dashboard); Name starts empty with the hint "e.g. Weekly sales summary"; Cards starts at "All KPI cards" with no card list; "Create report" is disabled while Name is empty or only spaces. "New report" gets the same hint and disabled button (its Dashboard stays editable), and "Edit report" shows its fixed Dashboard with the read-only select instead of `disabled` (decided by the owner, 2026-11-25).
- **The read-only select** (`form-components`, ADDED): a `readonly` state for the select of the forms: no chevron, no border, `surface-sunken` fill, a read-only, focusable field that shows the value and opens no list.
- The prefilled state shows no Preview, as a new report never does (design decision 4). This answers the designer's question about the Preview subject while Name is empty, pending her confirmation.

## Impact

- Specs: `alerts-screens` (added by `alerts-ui`, not yet living), `form-components`.
- Code later, after approval: `packages/frontend/src/screens/report-dialog.tsx`, `packages/frontend/src/ui/index.tsx` (`SelectInput` / `NativeSelect`), `packages/frontend/src/dashboard-header.tsx` only if the title has to be passed, `packages/design-system/src/styles/form.css`, a Storybook story.
- Unchanged: the API, `app-navigation` "Dashboard page header" (its "Email report… SHALL open the report dialog … with this dashboard chosen" still holds).
- Order: archive after `alerts-ui`, `alerts-ui-corrections` and `alerts-review-448`. The MODIFIED "The report dialog" is built on `alerts-ui-corrections`' version of it (the newest; `alerts-review-448` does not touch it). The ADDED "The read-only select" refers to "The native select", which `alerts-review-448` adds.
- Closes the waiting items `alerts-ui` 6.9 and `alerts-ui-corrections` 4.2 once implemented.
