## Why

The designer added three things to the Edit tab (Figma file `W4Mo7g2KGL29K7iuzp0V5u`: node 287:2125 "Inspector Edit · KPI polarity — light" and 299:2121 "Inspector Query · KPI polarity — light", and the dark frames):

1. A **Settings** section: a few fields a person can change by hand, shown by widget type. The Edit tab is now, top to bottom, "Refine this widget" (the AI field), "History" and "Settings".
2. A **pin toggle** next to each field label: a pinned field is kept by later AI edits.
3. A **history** with **Undo** in the inspector: every manual edit and pin toggle is an entry that can be undone.

Today the only manual edit is the Direction select in the Query tab (`query-tab.tsx`), which saves the whole dashboard with `baseVersion` and adds `/props/polarity` to `pinned`. A table's direction lives inside `/props/columns`, so it cannot be pinned on its own, a manual save leaves no trace of what changed, and the only undo is the canvas "Undo last change" that appears after an AI edit.

## What Changes

- **Edit tab** (frontend): "Refine this widget", "History" with Undo, and "Settings": one component, fields by widget type (Title; "Which change is good", a new design-system `SegmentedControl`, for a KpiCard and per delta column of a DataTable; Sort for a BarChart and a DataTable). Fields a type does not have are hidden. Each change is saved at once and pins its field.
- **Pin toggle** (design system + frontend): an `IconButton` with `aria-pressed` after each field label; `IconButton` gets a `tooltip` prop so the tooltip text can differ from the accessible name.
- **Pin contract** (catalog + model): `PINNED_PATH` also accepts `/props/columns/<field>/polarity`; the validator checks it names a delta column; `editWidget` restores it; `docs/catalog.md` and the JSON schema follow. No dashboard version change.
- **History and Undo** (backend + frontend): a `change` record on each manual save and revert (migration 0007), the versions list returns it with `widgetId`; the inspector lists the widget's entries with who and when, and its Undo is a forward save of this widget only, from the version before its latest entry.
- The Direction select leaves the Query tab; the generated direction line stays and **gets a "Change" button for editors** that opens the Edit tab at "Which change is good". This revises `low-confidence-reason-and-polarity-line` (#98), which gave the generated line no "Change".
- No prompt change.

## Capabilities

### Modified Capabilities

- `widget-pinning` (see `add-pinned-widget-fields`): a column polarity path.
- `widget-inspector` (see `add-widget-inspector`, `polish-widget-inspector`): the Edit tab layout, Settings, pin toggles, history, and the Change button of the direction line.
- `dashboard-versions` (new name for the versions API of `add-app-backend`): the `change` record, the list fields, the revert guard.
- `frontend-components` (see `add-widget-inspector`): `IconButton` tooltip, the icons, a `SegmentedControl`.

## Impact

- `packages/catalog` (`schema.ts` `PINNED_PATH`, `validate.ts`, `migrate.ts`, generated JSON schema, `docs/catalog.md`), `packages/model` (`pinned.ts`), `packages/backend` (migration `0007_version_change.sql`, `api/store.ts`, `api/dashboards.ts`, `openapi.ts`, an upgrade fixture generation, tests), `packages/design-system` (`IconButton`, the icons, `SegmentedControl`, stories, tests), `packages/frontend` (`canvas/query-tab.tsx`, `canvas/inspector.tsx`, new `canvas/settings.tsx` and `canvas/history.tsx`, `api.ts`, `messages.ts`, tests), `docs/ui.md`, `CHANGELOG.md`.
- This is a frontend, contract and API change with no prompt text change, so the eval gate does not apply.

## Out of scope

- Undo of an entry older than the latest, undo of an undo, and redo.
- The look of the Sort control: the designer has not drawn it, so it follows the design system's `Select` until she does.
- Pinning fields the Settings section does not show (the model-facing `pinned` list stays a list of paths).
- Changing the layout, size or position of a widget.
- A `BarChart` polarity (it has none).
- Any change to how the model reads pins (`restorePinned` keeps its contract: pinned values go back, `restored` lists paths).
